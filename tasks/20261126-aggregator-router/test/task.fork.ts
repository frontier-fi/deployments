import hre from 'hardhat';
import { expect } from 'chai';
import { Contract, ethers } from 'ethers';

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
import { AggregatorRouterDeployment } from '../input';

const FORK_BLOCK = 11963452;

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

  it('performs an atomic prepaid single-token swap', async () => {
    const alice = await getSigner();
    const zero = await impersonate(ZERO_ADDRESS);
    const { poolAddress, weth, usdc } = await initializeWethUsdcPool(alice);
    const amountIn = ethers.parseEther('1');
    const expectedAmountOut: bigint = await (
      aggregatorRouter.connect(zero) as Contract
    ).querySwapSingleTokenExactIn.staticCall(poolAddress, weth.target, usdc.target, amountIn, SEPOLIA_MULTICALL3, '0x');
    expect(expectedAmountOut).to.be.gt(0n);

    const swapData = aggregatorRouter.interface.encodeFunctionData('swapSingleTokenExactIn', [
      poolAddress,
      weth.target,
      usdc.target,
      amountIn,
      expectedAmountOut,
      MAX_UINT48,
      '0x',
    ]);

    await expect(
      swapWithPrepaidWeth(alice, {
        vault: input.Vault,
        router: aggregatorRouter,
        swapData,
        amountIn,
        tokenOut: usdc,
        amountOut: expectedAmountOut,
      })
    ).to.changeTokenBalances(usdc, [alice.address, SEPOLIA_MULTICALL3], [expectedAmountOut, 0n]);
  });

  it('refunds the unused WETH prepayment on an exact-out swap', async () => {
    const alice = await getSigner();
    const zero = await impersonate(ZERO_ADDRESS);
    const { poolAddress, weth, usdc } = await initializeWethUsdcPool(alice, ethers.id('aggregator-exact-out'));
    const exactAmountOut = ethers.parseUnits('1', 6);
    const expectedAmountIn: bigint = await (
      aggregatorRouter.connect(zero) as Contract
    ).querySwapSingleTokenExactOut.staticCall(
      poolAddress,
      weth.target,
      usdc.target,
      exactAmountOut,
      SEPOLIA_MULTICALL3,
      '0x'
    );
    expect(expectedAmountIn).to.be.gt(0n);

    const wethRefund = ethers.parseEther('0.1');
    const maxAmountIn = expectedAmountIn + wethRefund;
    const swapData = aggregatorRouter.interface.encodeFunctionData('swapSingleTokenExactOut', [
      poolAddress,
      weth.target,
      usdc.target,
      exactAmountOut,
      maxAmountIn,
      MAX_UINT48,
      '0x',
    ]);

    const tx = await swapWithPrepaidWeth(alice, {
      vault: input.Vault,
      router: aggregatorRouter,
      swapData,
      amountIn: maxAmountIn,
      tokenOut: usdc,
      amountOut: exactAmountOut,
      wethRefund,
    });

    await expect(tx).to.emit(weth, 'Transfer').withArgs(input.Vault, SEPOLIA_MULTICALL3, wethRefund);
    await expect(tx).to.changeTokenBalances(
      weth,
      [input.Vault, alice.address, SEPOLIA_MULTICALL3],
      [expectedAmountIn, wethRefund, 0n]
    );
    await expect(tx).to.changeTokenBalances(usdc, [alice.address, SEPOLIA_MULTICALL3], [exactAmountOut, 0n]);
  });

  it('rolls back the Vault prepayment when the swap expires', async () => {
    const alice = await getSigner();
    const { poolAddress, weth, usdc } = await initializeWethUsdcPool(alice, ethers.id('aggregator-expired-swap'));
    const amountIn = ethers.parseEther('1');
    const vaultBalance: bigint = await weth.balanceOf(input.Vault);
    const swapData = aggregatorRouter.interface.encodeFunctionData('swapSingleTokenExactIn', [
      poolAddress,
      weth.target,
      usdc.target,
      amountIn,
      0n,
      0n,
      '0x',
    ]);

    await expect(
      swapWithPrepaidWeth(alice, {
        vault: input.Vault,
        router: aggregatorRouter,
        swapData,
        amountIn,
        tokenOut: usdc,
        amountOut: 0n,
      })
    ).to.be.revertedWith('Multicall3: call failed');
    expect(await weth.balanceOf(input.Vault)).to.equal(vaultBalance);
  });
});
