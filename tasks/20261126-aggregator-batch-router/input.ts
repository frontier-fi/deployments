import { Task, TaskMode } from '@src';

export type AggregatorBatchRouterDeployment = {
  Vault: string;
  BatchRouterVersion: string;
};

const Vault = new Task('20261016-vault', TaskMode.READ_ONLY);

const BatchRouterVersion = JSON.stringify({
  name: 'AggregatorBatchRouter',
  version: 1,
  deployment: '20261126-aggregator-batch-router',
});

export default {
  Vault,
  BatchRouterVersion,
};
