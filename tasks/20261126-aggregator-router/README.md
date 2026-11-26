# 2026-11-26 Aggregator Router

Deploys `AggregatorRouter` for basic single-step swap operations (exact in / exact out) where the sender pays the required amounts to the Vault up front, avoiding Permit2 or token approval requirements.

The Vault address comes from `20261016-vault`.

Bytecode is from [`3995e954`](https://github.com/balancer/balancer-v3-monorepo/commit/3995e9542c7fbefe8988f05a73e94ea0b9e21710).

## Useful files

- [`AggregatorRouter` artifact](./artifact/AggregatorRouter.json)
