# Deployment framework

Task runner for deploying contracts and recording their addresses. Each deployment is a task: build info, inputs, a deploy script, artifacts, and per-network outputs.

Active tasks go in `tasks/`, one-off scripts in `scripts/`, and replaced tasks in `deprecated/`. How to add and run one is in [DEPLOYING.md](DEPLOYING.md).

Configured networks:

- `sepolia` (chain id 11155111)
- `base` (chain id 8453)
- `ethereum` (chain id 1)
- `monad` (chain id 143)

## Active Deployments

| Description                                   | Task ID                                                                              |
| --------------------------------------------- | ------------------------------------------------------------------------------------ |
| Authorizer                                    | [`20261013-authorizer`](./tasks/20261013-authorizer)                                 |
| Vault, with factory and ProtocolFeeController | [`20261016-vault`](./tasks/20261016-vault)                                           |
| Router                                        | [`20261019-router`](./tasks/20261019-router)                                         |
| Batch Router                                  | [`20261019-batch-router`](./tasks/20261019-batch-router)                             |
| Buffer Router                                 | [`20261020-buffer-router`](./tasks/20261020-buffer-router)                           |
| Composite Liquidity Router                    | [`20261020-composite-liquidity-router`](./tasks/20261020-composite-liquidity-router) |
| Weighted Pool factory                         | [`20261021-weighted-pool`](./tasks/20261021-weighted-pool)                           |
| Stable Pool factory                           | [`20261021-stable-pool`](./tasks/20261021-stable-pool)                               |
| Gyro E-CLP factory                            | [`20261021-gyro-eclp`](./tasks/20261021-gyro-eclp)                                   |
| Weighted Pool oracle factory                  | [`20261021-weighted-pool-oracle`](./tasks/20261021-weighted-pool-oracle)             |
| Stable Pool oracle factory                    | [`20261021-stable-pool-oracle`](./tasks/20261021-stable-pool-oracle)                 |
| Gyro E-CLP oracle factory                     | [`20261021-gyro-eclp-oracle`](./tasks/20261021-gyro-eclp-oracle)                     |
| Updatable Rate Provider factory               | [`20261126-updatable-rate-provider`](./tasks/20261126-updatable-rate-provider)       |
| Aggregator Router                             | [`20261126-aggregator-router`](./tasks/20261126-aggregator-router)                   |
| Aggregator Batch Router                       | [`20261126-aggregator-batch-router`](./tasks/20261126-aggregator-batch-router)       |
| Pool Swap Fee Helper                          | [`20261215-pool-swap-fee-helper`](./tasks/20261215-pool-swap-fee-helper)             |

## Scripts

| Description | Task ID |
| ----------- | ------- |

## Deprecated Deployments

| Description | Task ID |
| ----------- | ------- |
