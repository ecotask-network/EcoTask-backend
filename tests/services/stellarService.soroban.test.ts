import { Keypair } from '@stellar/stellar-sdk';

const mockGetAccount = jest.fn();
const mockPrepareTransaction = jest.fn();
const mockSendTransaction = jest.fn();
const mockGetTransaction = jest.fn();

jest.mock('@stellar/stellar-sdk', () => {
  const actual = jest.requireActual('@stellar/stellar-sdk');
  return {
    ...actual,
    Contract: jest.fn().mockImplementation((id: string) => ({
      contractId: () => id,
      call: jest.fn((method: string, ...args: unknown[]) =>
        actual.Operation.invokeHostFunction({
          func: actual.xdr.HostFunction.hostFunctionTypeInvokeContract(
            new actual.xdr.InvokeContractArgs({
              contractAddress: new actual.Address(id).toScAddress(),
              functionName: method,
              args: args as never[],
            }),
          ),
          auth: [],
        }),
      ),
    })),
    rpc: {
      ...actual.rpc,
      Server: jest.fn().mockImplementation(() => ({
        getAccount: mockGetAccount,
        prepareTransaction: mockPrepareTransaction,
        sendTransaction: mockSendTransaction,
        getTransaction: mockGetTransaction,
      })),
    },
  };
});

import config from '../../src/config/default';
import { submitReward } from '../../src/services/stellarService';

describe('stellarService Soroban RPC integration', () => {
  const oracleKp = Keypair.random();
  const userKp = Keypair.random();
  const contractId = 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4';

  const origSecret = config.stellar.oracleSecretKey;
  const origContractId = config.stellar.rewardEngineContractId;

  beforeEach(() => {
    jest.clearAllMocks();
    config.stellar.oracleSecretKey = oracleKp.secret();
    config.stellar.rewardEngineContractId = contractId;

    const { Account } = jest.requireActual('@stellar/stellar-sdk');
    mockGetAccount.mockResolvedValue(new Account(oracleKp.publicKey(), '100'));
    mockPrepareTransaction.mockImplementation(async (tx: unknown) => tx);
    mockSendTransaction
      .mockResolvedValueOnce({ status: 'PENDING', hash: 'tx-submit-proof' })
      .mockResolvedValueOnce({ status: 'PENDING', hash: 'tx-attest-proof' });
    mockGetTransaction.mockResolvedValue({ status: 'SUCCESS' });
  });

  afterAll(() => {
    config.stellar.oracleSecretKey = origSecret;
    config.stellar.rewardEngineContractId = origContractId;
  });

  it('invokes submit_proof and attest_proof on reward-engine when contractId and onChainTaskId are set', async () => {
    const txHash = await submitReward({
      userWallet: userKp.publicKey(),
      taskId: 'task-uuid-1',
      amount: '5000000',
      assetCode: 'USDC',
      onChainTaskId: 7,
      proofCid: 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi',
    });

    expect(txHash).toBe('tx-attest-proof');
    expect(mockGetAccount).toHaveBeenCalledTimes(2);
    expect(mockPrepareTransaction).toHaveBeenCalledTimes(2);
    expect(mockSendTransaction).toHaveBeenCalledTimes(2);
    expect(mockGetTransaction).toHaveBeenCalledWith('tx-submit-proof');
    expect(mockGetTransaction).toHaveBeenCalledWith('tx-attest-proof');
  });
});
