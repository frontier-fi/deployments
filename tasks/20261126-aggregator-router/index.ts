import { AggregatorRouterDeployment } from './input';
import { Task, TaskRunOptions } from '@src';

export default async (task: Task, { force, from }: TaskRunOptions = {}): Promise<void> => {
  const input = task.input() as AggregatorRouterDeployment;
  const args = [input.Vault, input.RouterVersion];
  await task.deployAndVerify('AggregatorRouter', args, from, force);
};
