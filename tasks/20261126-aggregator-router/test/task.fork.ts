import hre from 'hardhat';
import { expect } from 'chai';
import { Contract, ethers } from 'ethers';

import {
  AAVE,
  describeForkTest,
  gasLimitForDeployedCode,
  getForkedNetwork,
  getSigner,
  impersonate,
  MAX_UINT48,
  NO_POOL_ROLES,
  ONES_BYTES32,
  PERMIT2,
  poolCreatedAddress,
  SWAP_FEE,
  Task,
  TaskMode,
  WETH,
  ZERO_ADDRESS,
} from '@src';
import { AggregatorRouterDeployment } from '../input';

const FORK_BLOCK = 11963452;
const aave = AAVE.sepolia;

describeForkTest('AggregatorRouter', 'sepolia', FORK_BLOCK, function () {
  let task: Task;
  let aggregatorRouter: Contract;
  let input: AggregatorRouterDeployment;

  before('run task', async () => {
    task = new Task('20261126-aggregator-router', TaskMode.TEST, getForkedNetwork(hre));
    await task.run({ force: true });

    input = task.input() as AggregatorRouterDeployment;
    aggregatorRouter = await task.deployedInstance('AggregatorRouter');
  });

  it('checks aggregator router version', async () => {
    const routerVersion = JSON.parse(await aggregatorRouter.version());
    expect(routerVersion.name).to.equal('AggregatorRouter');
    expect(routerVersion.version).to.equal(1);
    expect(routerVersion.deployment).to.equal('20261126-aggregator-router');
  });

  it('checks vault reference', async () => {
    expect(await aggregatorRouter.getVault()).to.equal(input.Vault);
  });

  it('rejects direct ETH transfers', async () => {
    const alice = await getSigner();

    await expect(
      alice.sendTransaction({
        to: aggregatorRouter.target,
        value: ethers.parseEther('1.0'),
      })
    ).to.be.revertedWithCustomError(aggregatorRouter, 'CannotReceiveEth');
  });

  it('performs a prepaid single-token swap', async () => {
    const alice = await getSigner();
    const zero = await impersonate(ZERO_ADDRESS);

    const wethAddress = WETH.sepolia;
    const usdcAddress = aave.USDC;
    const sortedTokens = [wethAddress, usdcAddress].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

    const stablePoolTask = new Task('20261021-stable-pool', TaskMode.READ_ONLY, getForkedNetwork(hre));
    const factory = await stablePoolTask.deployedInstance('StablePoolFactory');
    const createArgs = [
      'DO NOT USE - Mock Aggregator Pool',
      'MOCK',
      sortedTokens.map((token) => ({ token, tokenType: 0, rateProvider: ZERO_ADDRESS, paysYieldFees: false })),
      1000n,
      NO_POOL_ROLES,
      SWAP_FEE,
      ZERO_ADDRESS,
      false,
      false,
      ONES_BYTES32,
    ] as const;
    const gasLimit = await gasLimitForDeployedCode(
      factory,
      factory.interface.encodeFunctionData('create', [...createArgs])
    );
    const receipt = await (await factory.connect(alice).create(...createArgs, { gasLimit })).wait();
    const poolAddress = poolCreatedAddress(factory, receipt);

    const weth = new ethers.Contract(
      wethAddress,
      [
        'function deposit() payable',
        'function approve(address spender, uint256 amount) returns (bool)',
        'function transfer(address to, uint256 amount) returns (bool)',
        'function balanceOf(address) view returns (uint256)',
      ],
      alice
    );
    const usdc = new ethers.Contract(
      usdcAddress,
      [
        'function approve(address spender, uint256 amount) returns (bool)',
        'function transfer(address to, uint256 amount) returns (bool)',
        'function balanceOf(address) view returns (uint256)',
      ],
      alice
    );
    const faucet = new ethers.Contract(
      aave.faucet,
      ['function mint(address token, address to, uint256 amount) returns (uint256)'],
      alice
    );

    const wethInit = ethers.parseEther('10');
    const usdcInit = 10n * 10n ** 6n;
    const wethSwapIn = ethers.parseEther('1');

    await weth.deposit({ value: wethInit + wethSwapIn });
    await faucet.mint(usdcAddress, alice.address, usdcInit);

    const permit2 = new ethers.Contract(
      PERMIT2,
      ['function approve(address token, address spender, uint160 amount, uint48 expiration)'],
      alice
    );
    const routerTask = new Task('20261019-router', TaskMode.READ_ONLY, getForkedNetwork(hre));
    const router = await routerTask.deployedInstance('Router');

    await weth.approve(PERMIT2, wethInit);
    await usdc.approve(PERMIT2, usdcInit);
    await permit2.approve(wethAddress, router.target, wethInit, MAX_UINT48);
    await permit2.approve(usdcAddress, router.target, usdcInit, MAX_UINT48);

    const exactAmountsIn = sortedTokens.map((t) =>
      t.toLowerCase() === wethAddress.toLowerCase() ? wethInit : usdcInit
    );
    await (router.connect(alice) as Contract).initialize(poolAddress, sortedTokens, exactAmountsIn, 0, false, '0x');

    const expectedAmountOut: bigint = await (
      aggregatorRouter.connect(zero) as Contract
    ).querySwapSingleTokenExactIn.staticCall(poolAddress, wethAddress, usdcAddress, wethSwapIn, alice.address, '0x');
    expect(expectedAmountOut).to.be.gt(0n);

    const usdcBefore: bigint = await usdc.balanceOf(alice.address);

    // Pay tokenIn directly to the Vault upfront without any Permit2 approval for AggregatorRouter.
    await weth.transfer(input.Vault, wethSwapIn);
    await (aggregatorRouter.connect(alice) as Contract).swapSingleTokenExactIn(
      poolAddress,
      wethAddress,
      usdcAddress,
      wethSwapIn,
      expectedAmountOut,
      MAX_UINT48,
      '0x'
    );

    const usdcAfter: bigint = await usdc.balanceOf(alice.address);
    expect(usdcAfter).to.equal(usdcBefore + expectedAmountOut);
  });
});
