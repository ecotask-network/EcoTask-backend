import {
  Keypair,
  TransactionBuilder,
  Asset,
  Operation,
  Networks,
  BASE_FEE,
  Horizon,
  Contract,
  Address,
  nativeToScVal,
  rpc,
} from '@stellar/stellar-sdk';
const Server = Horizon.Server;
import { randomBytes, randomUUID } from 'crypto';
import config from '../config/default';
import logger from '../utils/logger.js';

export function generateChallenge(): string {
  return randomBytes(32).toString('hex');
}

export function verifyStellarSignature(
  wallet: string,
  message: string,
  signature: string,
): boolean {
  try {
    const keypair = Keypair.fromPublicKey(wallet);
    return keypair.verify(Buffer.from(message), Buffer.from(signature, 'hex'));
  } catch {
    return false;
  }
}

export interface RewardParams {
  userWallet: string;
  taskId: string;
  amount: string;
  assetCode: string;
  onChainTaskId?: number | bigint;
  proofCid?: string;
  oracleSecretKey?: string;
}

const SOROBAN_POLL_INTERVAL_MS = 1500;
const SOROBAN_MAX_POLLS = 20;

async function invokeContractMethod(
  rpcServer: rpc.Server,
  contractId: string,
  oracleKeypair: Keypair,
  networkPassphrase: string,
  method: string,
  args: ReturnType<typeof nativeToScVal>[],
): Promise<string> {
  const account = await rpcServer.getAccount(oracleKeypair.publicKey());
  const contract = new Contract(contractId);

  const builtTx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();

  const preparedTx = await rpcServer.prepareTransaction(builtTx);
  preparedTx.sign(oracleKeypair);

  const sendResponse = await rpcServer.sendTransaction(preparedTx);
  if (sendResponse.status === 'ERROR') {
    throw new Error(
      `Soroban ${method} submission error: ${JSON.stringify(sendResponse.errorResult)}`,
    );
  }

  for (let i = 0; i < SOROBAN_MAX_POLLS; i++) {
    const txStatus = await rpcServer.getTransaction(sendResponse.hash);
    if (txStatus.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return sendResponse.hash;
    }
    if (txStatus.status === rpc.Api.GetTransactionStatus.FAILED) {
      throw new Error(`Soroban ${method} failed on-chain: ${sendResponse.hash}`);
    }
    await new Promise((resolve) => setTimeout(resolve, SOROBAN_POLL_INTERVAL_MS));
  }

  throw new Error(
    `Soroban ${method} timed out waiting for confirmation: ${sendResponse.hash}`,
  );
}

/**
 * Submits and attests a verified proof on the Soroban `reward-engine` contract.
 * When the contract's approval quorum is met, `attest_proof` atomically marks
 * the task completed in `task-registry` and releases escrowed USDC (or mints ECO).
 */
export async function submitSorobanReward(params: {
  userWallet: string;
  onChainTaskId: number | bigint;
  proofCid: string;
  amount: string;
  oracleSecretKey?: string;
}): Promise<string> {
  const contractId = config.stellar.rewardEngineContractId;
  if (!contractId) {
    throw new Error('REWARD_ENGINE_CONTRACT_ID is not configured');
  }

  const secret = params.oracleSecretKey || config.stellar.oracleSecretKey;
  const oracleKeypair = Keypair.fromSecret(secret);
  const networkPassphrase =
    config.stellar.network === 'testnet' ? Networks.TESTNET : Networks.PUBLIC;
  const rpcServer = new rpc.Server(config.stellar.sorobanRpcUrl);

  const oracleScVal = new Address(oracleKeypair.publicKey()).toScVal();
  const userScVal = new Address(params.userWallet).toScVal();
  const taskIdScVal = nativeToScVal(BigInt(params.onChainTaskId), { type: 'u64' });
  const cidScVal = nativeToScVal(params.proofCid, { type: 'string' });
  const amountScVal = nativeToScVal(BigInt(params.amount), { type: 'i128' });

  await invokeContractMethod(
    rpcServer,
    contractId,
    oracleKeypair,
    networkPassphrase,
    'submit_proof',
    [oracleScVal, userScVal, taskIdScVal, cidScVal],
  );

  return invokeContractMethod(
    rpcServer,
    contractId,
    oracleKeypair,
    networkPassphrase,
    'attest_proof',
    [oracleScVal, userScVal, taskIdScVal, amountScVal],
  );
}

export async function submitReward(params: RewardParams): Promise<string> {
  const {
    userWallet,
    taskId,
    amount,
    assetCode,
    onChainTaskId,
    proofCid,
    oracleSecretKey,
  } = params;

  const effectiveSecret = oracleSecretKey || config.stellar.oracleSecretKey;
  if (!effectiveSecret || effectiveSecret === 'mock') {
    logger.info('Mock Stellar reward', {
      amount: Number(amount) / 10000000,
      assetCode,
      userWallet,
      taskId,
    });
    return `mock-tx-${randomUUID()}`;
  }

  if (config.stellar.rewardEngineContractId && onChainTaskId !== undefined && proofCid) {
    return submitSorobanReward({
      userWallet,
      onChainTaskId,
      proofCid,
      amount,
      oracleSecretKey: effectiveSecret,
    });
  }

  const oracleKeypair = Keypair.fromSecret(config.stellar.oracleSecretKey);
  const server = new Server(
    config.stellar.network === 'testnet'
      ? 'https://horizon-testnet.stellar.org'
      : 'https://horizon.stellar.org',
  );

  const oracleAccount = await server.loadAccount(oracleKeypair.publicKey());
  const asset = new Asset(assetCode, oracleKeypair.publicKey());

  const m = BigInt(amount);
  const isNegative = m < 0n;
  const absMicros = isNegative ? -m : m;
  const integerPart = absMicros / 10000000n;
  const fractionalPart = absMicros % 10000000n;
  const sign = isNegative ? '-' : '';
  const decimalAmount = `${sign}${integerPart}.${fractionalPart.toString().padStart(7, '0')}`;

  const transaction = new TransactionBuilder(oracleAccount, {
    fee: BASE_FEE,
    networkPassphrase:
      config.stellar.network === 'testnet' ? Networks.TESTNET : Networks.PUBLIC,
  })
    .addOperation(
      Operation.payment({
        destination: userWallet,
        asset,
        amount: decimalAmount,
      }),
    )
    .setTimeout(30)
    .build();

  transaction.sign(oracleKeypair);
  const result = await server.submitTransaction(transaction);
  return result.hash;
}
