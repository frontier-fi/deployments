# 2026-12-15 Pool Swap Fee Helper

Deploys `PoolSwapFeeHelper`, which lets accounts other than governance set static swap fees on chosen pools. The helper's owner groups pools into pool sets and gives each set a manager. A manager can set the swap fee of the pools in its set and hand the set to a new manager. Pools with a swap fee manager cannot be added.

The helper can only change fees once governance grants it the Vault's `setStaticSwapFeePercentage` action id. The owner is the Safe `0xAD2906fAf5eFEC651f54372b121414FF0EeC6B1D`.

The Vault address comes from `20261016-vault`.

Bytecode is from [`2a73ff06`](https://github.com/balancer/balancer-v3-monorepo/commit/2a73ff06cfe55482bdebc37ee74ca3b93d9ea062), the same build as Balancer's `20250919-v3-pool-swap-fee-helper-v2`.

## Useful files

- [Ethereum addresses](./output/ethereum.json)
- [Base addresses](./output/base.json)
- [Monad addresses](./output/monad.json)
- [Sepolia addresses](./output/sepolia.json)
- [`PoolSwapFeeHelper` artifact](./artifact/PoolSwapFeeHelper.json)
