# 2026-11-26 Aggregator Batch Router

Deploys `AggregatorBatchRouter` for multi-hop swaps with ERC4626 buffer wrapping and unwrapping, without Permit2 or router token approvals.

Transfer the input tokens to the Vault and call the router in the same transaction. The Vault credits prepayments from its token balance without tracking the sender of each transfer. A separate transfer can expose the funds to another caller, and a swap revert leaves that transfer in place.

The Vault address comes from `20261016-vault`.

Bytecode is from [`36ff0058`](https://github.com/balancer/balancer-v3-monorepo/commit/36ff00582ed1e75bd3b58b5c4394f5285df9da84).

## Useful files

- [Ethereum addresses](./output/ethereum.json)
- [Base addresses](./output/base.json)
- [Monad addresses](./output/monad.json)
- [Sepolia addresses](./output/sepolia.json)
- [`AggregatorBatchRouter` artifact](./artifact/AggregatorBatchRouter.json)
