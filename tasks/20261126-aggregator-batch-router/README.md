# 2026-11-26 Aggregator Batch Router

Deploys `AggregatorBatchRouter` for complex multi-hop swaps (supports ERC4626 buffer wrap / unwrap) where the sender pays the required amounts to the Vault up front, avoiding Permit2 or token approval requirements.

The Vault address comes from `20261016-vault`.

Bytecode is from [`36ff0058`](https://github.com/balancer/balancer-v3-monorepo/commit/36ff00582ed1e75bd3b58b5c4394f5285df9da84).

## Useful files

- [`AggregatorBatchRouter` artifact](./artifact/AggregatorBatchRouter.json)
