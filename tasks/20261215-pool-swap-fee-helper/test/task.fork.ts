import hre from 'hardhat';
import { expect } from 'chai';
import { Contract, ethers } from 'ethers';

import { describeForkTest, getForkedNetwork, getSigner, impersonate, Task, TaskMode } from '@src';
import { PoolSwapFeeHelperDeployment } from '../input';

const FORK_BLOCK = 12342197;

describeForkTest('PoolSwapFeeHelper', 'sepolia', FORK_BLOCK, function () {
  const NEW_SWAP_FEE = ethers.parseEther('0.01234');

  let task: Task;
  let input: PoolSwapFeeHelperDeployment;
  let feeHelper: Contract;
  let vaultAdmin: Contract;
  let vaultExtension: Contract;
  let authorizer: Contract;
  let pool: string;
  let poolSetId: bigint;
  let oldSwapFee: bigint;

  before('run task', async () => {
    task = new Task('20261215-pool-swap-fee-helper', TaskMode.TEST, getForkedNetwork(hre));
    await task.run({ force: true });

    input = task.input() as PoolSwapFeeHelperDeployment;
    feeHelper = await task.deployedInstance('PoolSwapFeeHelper');
  });

  before('load vault, authorizer and pool', async () => {
    const vaultTask = new Task('20261016-vault', TaskMode.READ_ONLY, getForkedNetwork(hre));
    const vault = await vaultTask.deployedInstance('Vault');
    vaultAdmin = (await vaultTask.deployedInstance('VaultAdmin')).attach(vault.target.toString()) as Contract;
    vaultExtension = (await vaultTask.deployedInstance('VaultExtension')).attach(vault.target.toString()) as Contract;

    const authorizerTask = new Task('20261013-authorizer', TaskMode.READ_ONLY, getForkedNetwork(hre));
    authorizer = await authorizerTask.deployedInstance('Authorizer');

    const poolTask = new Task('20261021-weighted-pool', TaskMode.READ_ONLY, getForkedNetwork(hre));
    pool = poolTask.output().MockWeightedPool;
  });

  it('is owned by the helper admin', async () => {
    expect(await feeHelper.owner()).to.equal(input.HelperAdmin);
    expect(await feeHelper.vault()).to.equal(input.Vault);
  });

  it('cannot set swap fees before governance grants the action id', async () => {
    const admin = await impersonate(input.HelperAdmin);
    const manager = await getSigner(1);

    await feeHelper.connect(admin)['createPoolSet(address,address[])'](manager.address, [pool]);
    poolSetId = await feeHelper.getPoolSetIdForManager(manager.address);

    expect(await feeHelper.getManagerForPoolSet(poolSetId)).to.equal(manager.address);
    expect(await feeHelper.isPoolInSet(pool, poolSetId)).to.equal(true);

    await expect(
      feeHelper.connect(manager).setStaticSwapFeePercentage(pool, NEW_SWAP_FEE)
    ).to.be.revertedWithCustomError(vaultAdmin, 'SenderNotAllowed');
  });

  it('lets the manager set swap fees once the action id is granted', async () => {
    const admin = await impersonate(input.HelperAdmin);
    const manager = await getSigner(1);

    const selector = vaultAdmin.interface.getFunction('setStaticSwapFeePercentage')!.selector;
    await authorizer.connect(admin).grantRole(await vaultAdmin.getActionId(selector), feeHelper.target);

    oldSwapFee = await vaultExtension.getStaticSwapFeePercentage(pool);
    expect(oldSwapFee).not.to.equal(NEW_SWAP_FEE);

    await feeHelper.connect(manager).setStaticSwapFeePercentage(pool, NEW_SWAP_FEE);
    expect(await vaultExtension.getStaticSwapFeePercentage(pool)).to.equal(NEW_SWAP_FEE);
  });

  it('rejects swap fee changes from others', async () => {
    const stranger = await getSigner(3);
    await expect(feeHelper.connect(stranger).setStaticSwapFeePercentage(pool, oldSwapFee)).to.be.reverted;
  });

  it('lets the manager hand the pool set to a new manager', async () => {
    const manager = await getSigner(1);
    const newManager = await getSigner(2);

    await feeHelper.connect(manager).transferPoolSetOwnership(newManager.address);
    expect(await feeHelper.getManagerForPoolSet(poolSetId)).to.equal(newManager.address);

    await expect(feeHelper.connect(manager).setStaticSwapFeePercentage(pool, oldSwapFee)).to.be.reverted;

    await feeHelper.connect(newManager).setStaticSwapFeePercentage(pool, oldSwapFee);
    expect(await vaultExtension.getStaticSwapFeePercentage(pool)).to.equal(oldSwapFee);
  });
});
