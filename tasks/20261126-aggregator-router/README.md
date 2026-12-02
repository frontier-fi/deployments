# 2026-11-26 Aggregator Router

Deploys `AggregatorRouter` for single-step exact-in and exact-out swaps without Permit2 or router token approvals.

Transfer the input tokens to the Vault and call the router in the same transaction. The Vault credits prepayments from its token balance without tracking the sender of each transfer. A separate transfer can expose the funds to another caller, and a swap revert leaves that transfer in place.

The Vault address comes from `20261016-vault`.

Bytecode is from [`3995e954`](https://github.com/balancer/balancer-v3-monorepo/commit/3995e9542c7fbefe8988f05a73e94ea0b9e21710).

## Useful files

- [Ethereum addresses](./output/ethereum.json)
- [Base addresses](./output/base.json)
- [Monad addresses](./output/monad.json)
- [Sepolia addresses](./output/sepolia.json)
- [`AggregatorRouter` artifact](./artifact/AggregatorRouter.json)
