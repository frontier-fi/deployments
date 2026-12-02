import { Task, TaskMode } from '@src';

export type AggregatorRouterDeployment = {
  Vault: string;
  RouterVersion: string;
};

const Vault = new Task('20261016-vault', TaskMode.READ_ONLY);

const RouterVersion = JSON.stringify({
  name: 'AggregatorRouter',
  version: 1,
  deployment: '20261126-aggregator-router',
});

export default {
  Vault,
  RouterVersion,
};
