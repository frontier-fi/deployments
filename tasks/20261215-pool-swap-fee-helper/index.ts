import { PoolSwapFeeHelperDeployment } from './input';
import { Task, TaskRunOptions } from '@src';

export default async (task: Task, { force, from }: TaskRunOptions = {}): Promise<void> => {
  const input = task.input() as PoolSwapFeeHelperDeployment;
  const args = [input.Vault, input.HelperAdmin];
  await task.deployAndVerify('PoolSwapFeeHelper', args, from, force);
};
