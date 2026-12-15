import { Task, TaskMode } from '@src';

export type PoolSwapFeeHelperDeployment = {
  Vault: string;
  HelperAdmin: string;
};

const Vault = new Task('20261016-vault', TaskMode.READ_ONLY);

const HelperAdmin = '0xAD2906fAf5eFEC651f54372b121414FF0EeC6B1D';

export default {
  Vault,
  sepolia: {
    HelperAdmin,
  },
  base: {
    HelperAdmin,
  },
  ethereum: {
    HelperAdmin,
  },
  monad: {
    HelperAdmin,
  },
};
