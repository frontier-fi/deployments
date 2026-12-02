import hre from 'hardhat';
import { Contract, ContractTransactionResponse, ethers } from 'ethers';
import { SignerWithAddress } from '@nomicfoundation/hardhat-ethers/signers';

import {
  AAVE,
  gasLimitForDeployedCode,
  getForkedNetwork,
  MAX_UINT48,
  NO_POOL_ROLES,
  ONES_BYTES32,
  PERMIT2,
  poolCreatedAddress,
  SWAP_FEE,
  Task,
  TaskMode,
  WETH,
  ZERO_ADDRESS,
} from '@src';

// https://github.com/mds1/multicall3/blob/main/deployments.json
export const SEPOLIA_MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11';

const wethAddress = WETH.sepolia;
const usdcAddress = AAVE.sepolia.USDC;
const erc20Abi = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
];
const wethAbi = [
  ...erc20Abi,
  'function deposit() payable',
  'event Transfer(address indexed from, address indexed to, uint256 amount)',
];
const wethInterface = new ethers.Interface(wethAbi);

export async function initializeWethUsdcPool(
  signer: SignerWithAddress,
  salt = ONES_BYTES32
): Promise<{ poolAddress: string; weth: Contract; usdc: Contract }> {
  const sortedTokens = [wethAddress, usdcAddress].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const network = getForkedNetwork(hre);
  const factoryTask = new Task('20261021-stable-pool', TaskMode.READ_ONLY, network);
  const factory = (await factoryTask.deployedInstance('StablePoolFactory')).connect(signer) as Contract;
  const createArgs = [
    'DO NOT USE - Mock Aggregator Pool',
    'MOCK',
    sortedTokens.map((token) => ({ token, tokenType: 0, rateProvider: ZERO_ADDRESS, paysYieldFees: false })),
    1000n,
    NO_POOL_ROLES,
    SWAP_FEE,
    ZERO_ADDRESS,
    false,
    false,
    salt,
  ] as const;
  const gasLimit = await gasLimitForDeployedCode(
    factory,
    factory.interface.encodeFunctionData('create', [...createArgs])
  );
  const receipt = await (await factory.create(...createArgs, { gasLimit })).wait();
  const poolAddress = poolCreatedAddress(factory, receipt);

  const weth = new Contract(wethAddress, wethAbi, signer);
  const usdc = new Contract(usdcAddress, erc20Abi, signer);
  const faucet = new Contract(
    AAVE.sepolia.faucet,
    ['function mint(address token, address to, uint256 amount) returns (uint256)'],
    signer
  );
  const wethInit = ethers.parseEther('10');
  const usdcInit = 10n * 10n ** 6n;
  await weth.deposit({ value: wethInit });
  await faucet.mint(usdcAddress, signer.address, usdcInit);

  const permit2 = new Contract(
    PERMIT2,
    ['function approve(address token, address spender, uint160 amount, uint48 expiration)'],
    signer
  );
  const routerTask = new Task('20261019-router', TaskMode.READ_ONLY, network);
  const router = (await routerTask.deployedInstance('Router')).connect(signer) as Contract;

  await weth.approve(PERMIT2, wethInit);
  await usdc.approve(PERMIT2, usdcInit);
  await permit2.approve(wethAddress, router.target, wethInit, MAX_UINT48);
  await permit2.approve(usdcAddress, router.target, usdcInit, MAX_UINT48);

  const exactAmountsIn = sortedTokens.map((token) =>
    token.toLowerCase() === wethAddress.toLowerCase() ? wethInit : usdcInit
  );
  await (await router.initialize(poolAddress, sortedTokens, exactAmountsIn, 0, false, '0x')).wait();

  return { poolAddress, weth, usdc };
}

export async function swapWithPrepaidWeth(
  signer: SignerWithAddress,
  {
    vault,
    router,
    swapData,
    amountIn,
    tokenOut,
    amountOut,
    wethRefund = 0n,
  }: {
    vault: string;
    router: Contract;
    swapData: string;
    amountIn: bigint;
    tokenOut: Contract;
    amountOut: bigint;
    wethRefund?: bigint;
  }
): Promise<ContractTransactionResponse> {
  const multicall = new Contract(
    SEPOLIA_MULTICALL3,
    [
      'function aggregate3Value((address target, bool allowFailure, uint256 value, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[])',
    ],
    signer
  );
  // Wrap and prepay the supplied ETH, then forward the swap output and any expected refund in the same transaction.
  const calls = [
    {
      target: wethAddress,
      allowFailure: false,
      value: amountIn,
      callData: wethInterface.encodeFunctionData('deposit'),
    },
    {
      target: wethAddress,
      allowFailure: false,
      value: 0n,
      callData: wethInterface.encodeFunctionData('transfer', [vault, amountIn]),
    },
    { target: router.target, allowFailure: false, value: 0n, callData: swapData },
    {
      target: tokenOut.target,
      allowFailure: false,
      value: 0n,
      callData: tokenOut.interface.encodeFunctionData('transfer', [signer.address, amountOut]),
    },
  ];
  if (wethRefund > 0n) {
    calls.push({
      target: wethAddress,
      allowFailure: false,
      value: 0n,
      callData: wethInterface.encodeFunctionData('transfer', [signer.address, wethRefund]),
    });
  }
  return multicall.aggregate3Value(calls, { value: amountIn });
}
