import { AggregatorBatchRouterDeployment } from './input';
import { Task, TaskRunOptions } from '@src';

export default async (task: Task, { force, from }: TaskRunOptions = {}): Promise<void> => {
  const input = task.input() as AggregatorBatchRouterDeployment;
  const args = [input.Vault, input.BatchRouterVersion];
  await task.deployAndVerify('AggregatorBatchRouter', args, from, force);
};
