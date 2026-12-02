import hre from 'hardhat';
import { expect } from 'chai';
import { Contract, ethers } from 'ethers';
import { SignerWithAddress } from '@nomicfoundation/hardhat-ethers/signers';

import {
  describeForkTest,
  getForkedNetwork,
  getSigner,
  impersonate,
  MAX_UINT48,
  Task,
  TaskMode,
  ZERO_ADDRESS,
} from '@src';
import { initializeWethUsdcPool, SEPOLIA_MULTICALL3, swapWithPrepaidWeth } from '../../aggregatorRouterTestHelpers';
import { AggregatorBatchRouterDeployment } from '../input';

const FORK_BLOCK = 11963452;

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

  it('performs an atomic prepaid single-hop swap', async () => {
    const alice = await getSigner();
    const { poolAddress, weth, usdc } = await initializeWethUsdcPool(alice);
    await expectPrepaidSwap(
      alice,
      await weth.getAddress(),
      [{ pool: poolAddress, tokenOut: await usdc.getAddress(), isBuffer: false }],
      usdc
    );
  });

  it('uses the first hop output as input to a second pool', async () => {
    const alice = await getSigner();
    const firstPool = await initializeWethUsdcPool(alice, ethers.id('aggregator-batch-first-hop'));
    const secondPool = await initializeWethUsdcPool(alice, ethers.id('aggregator-batch-second-hop'));
    const wethAddress = await firstPool.weth.getAddress();
    await expectPrepaidSwap(
      alice,
      wethAddress,
      [
        { pool: firstPool.poolAddress, tokenOut: await firstPool.usdc.getAddress(), isBuffer: false },
        { pool: secondPool.poolAddress, tokenOut: wethAddress, isBuffer: false },
      ],
      firstPool.weth
    );
  });

  async function expectPrepaidSwap(
    signer: SignerWithAddress,
    tokenIn: string,
    steps: { pool: string; tokenOut: string; isBuffer: boolean }[],
    tokenOut: Contract
  ): Promise<void> {
    const zero = await impersonate(ZERO_ADDRESS);
    const amountIn = ethers.parseEther('1');
    const path = { tokenIn, steps, exactAmountIn: amountIn, minAmountOut: 0n };
    const queryResult = await (aggregatorBatchRouter.connect(zero) as Contract).querySwapExactIn.staticCall(
      [path],
      SEPOLIA_MULTICALL3,
      '0x'
    );
    expect(queryResult.tokensOut).to.deep.equal([await tokenOut.getAddress()]);
    expect(queryResult.pathAmountsOut[0]).to.equal(queryResult.amountsOut[0]);

    const expectedAmountOut: bigint = queryResult.amountsOut[0];
    expect(expectedAmountOut).to.be.gt(0n);

    const swapData = aggregatorBatchRouter.interface.encodeFunctionData('swapExactIn', [
      [{ ...path, minAmountOut: expectedAmountOut }],
      MAX_UINT48,
      '0x',
    ]);

    await expect(
      swapWithPrepaidWeth(signer, {
        vault: input.Vault,
        router: aggregatorBatchRouter,
        swapData,
        amountIn,
        tokenOut,
        amountOut: expectedAmountOut,
      })
    ).to.changeTokenBalances(tokenOut, [signer.address, SEPOLIA_MULTICALL3], [expectedAmountOut, 0n]);
  }
});
