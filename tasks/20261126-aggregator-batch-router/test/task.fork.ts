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
import { AggregatorBatchRouterDeployment } from '../input';

const FORK_BLOCK = 11963452;
const aave = AAVE.sepolia;

describeForkTest('AggregatorBatchRouter', 'sepolia', FORK_BLOCK, function () {
  let task: Task;
  let aggregatorBatchRouter: Contract;
  let input: AggregatorBatchRouterDeployment;

  before('run task', async () => {
    task = new Task('20261126-aggregator-batch-router', TaskMode.TEST, getForkedNetwork(hre));
    await task.run({ force: true });

    input = task.input() as AggregatorBatchRouterDeployment;
    aggregatorBatchRouter = await task.deployedInstance('AggregatorBatchRouter');
  });

  it('checks aggregator batch router version', async () => {
    const batchRouterVersion = JSON.parse(await aggregatorBatchRouter.version());
    expect(batchRouterVersion.name).to.equal('AggregatorBatchRouter');
    expect(batchRouterVersion.version).to.equal(1);
    expect(batchRouterVersion.deployment).to.equal('20261126-aggregator-batch-router');
  });

  it('sets Permit2 and WETH to zero address', async () => {
    expect(await aggregatorBatchRouter.getPermit2()).to.equal(ZERO_ADDRESS);
    expect(await aggregatorBatchRouter.getWeth()).to.equal(ZERO_ADDRESS);
  });

  it('reverts on multicall and direct ETH transfers', async () => {
    const alice = await getSigner();

    await expect((aggregatorBatchRouter.connect(alice) as Contract).multicall([])).to.be.revertedWithCustomError(
      aggregatorBatchRouter,
      'OperationNotSupported'
    );

    await expect(
      alice.sendTransaction({
        to: aggregatorBatchRouter.target,
        value: ethers.parseEther('1.0'),
      })
    ).to.be.revertedWithCustomError(aggregatorBatchRouter, 'EthTransfer');
  });

  it('performs a prepaid batch swap', async () => {
    const alice = await getSigner();
    const zero = await impersonate(ZERO_ADDRESS);

    const wethAddress = WETH.sepolia;
    const usdcAddress = aave.USDC;
    const sortedTokens = [wethAddress, usdcAddress].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

    const stablePoolTask = new Task('20261021-stable-pool', TaskMode.READ_ONLY, getForkedNetwork(hre));
    const factory = await stablePoolTask.deployedInstance('StablePoolFactory');
    const createArgs = [
      'DO NOT USE - Mock Aggregator Batch Pool',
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

    const pathsExactIn = [
      {
        tokenIn: wethAddress,
        steps: [{ pool: poolAddress, tokenOut: usdcAddress, isBuffer: false }],
        exactAmountIn: wethSwapIn,
        minAmountOut: 1n,
      },
    ];

    const queryResult = await (aggregatorBatchRouter.connect(zero) as Contract).querySwapExactIn.staticCall(
      pathsExactIn,
      alice.address,
      '0x'
    );
    expect(queryResult.tokensOut[0].toLowerCase()).to.equal(usdcAddress.toLowerCase());
    expect(queryResult.pathAmountsOut[0]).to.equal(queryResult.amountsOut[0]);

    const expectedAmountOut: bigint = queryResult.amountsOut[0];
    expect(expectedAmountOut).to.be.gt(0n);

    pathsExactIn[0].minAmountOut = expectedAmountOut;
    const usdcBefore: bigint = await usdc.balanceOf(alice.address);

    // Pay tokenIn directly to the Vault upfront without Permit2 approval for AggregatorBatchRouter.
    await weth.transfer(input.Vault, wethSwapIn);
    await (aggregatorBatchRouter.connect(alice) as Contract).swapExactIn(pathsExactIn, MAX_UINT48, '0x');

    const usdcAfter: bigint = await usdc.balanceOf(alice.address);
    expect(usdcAfter).to.equal(usdcBefore + expectedAmountOut);
  });
});
