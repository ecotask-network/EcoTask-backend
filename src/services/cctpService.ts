/**
 * Circle CCTP cross-chain sponsor funding helper.
 *
 * Allows corporate/ESG climate sponsors holding native USDC on EVM chains
 * (Ethereum, Base, Arbitrum, Optimism, Polygon) to bridge directly into a
 * Stellar escrow account without manual multi-step swaps.
 */

export type CctpSourceChain = 'ethereum' | 'base' | 'arbitrum' | 'optimism' | 'polygon';

export interface CctpChainInfo {
  chain: CctpSourceChain;
  cctpDomain: number;
  usdcAddress: string;
}

export const CCTP_SOURCE_CHAINS: Record<CctpSourceChain, CctpChainInfo> = {
  ethereum: {
    chain: 'ethereum',
    cctpDomain: 0,
    usdcAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  },
  arbitrum: {
    chain: 'arbitrum',
    cctpDomain: 3,
    usdcAddress: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831',
  },
  base: {
    chain: 'base',
    cctpDomain: 6,
    usdcAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  },
  optimism: {
    chain: 'optimism',
    cctpDomain: 2,
    usdcAddress: '0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85',
  },
  polygon: {
    chain: 'polygon',
    cctpDomain: 7,
    usdcAddress: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
  },
};

export interface CctpBridgePlan {
  sourceChain: CctpSourceChain;
  sourceDomain: number;
  sourceUsdcContract: string;
  destinationChain: 'stellar';
  destinationWallet: string;
  amountUsdcMicros: string;
  taskId?: string;
}

export function buildCctpBridgePlan(params: {
  sourceChain: CctpSourceChain;
  destinationWallet: string;
  amountUsdcMicros: bigint | string;
  taskId?: string;
}): CctpBridgePlan {
  const info = CCTP_SOURCE_CHAINS[params.sourceChain];
  if (!info) {
    throw new Error(`Unsupported CCTP source chain: ${params.sourceChain}`);
  }
  if (!/^G[A-Z2-7]{55}$/.test(params.destinationWallet)) {
    throw new Error('Invalid Stellar destination wallet address');
  }
  const amount = BigInt(params.amountUsdcMicros);
  if (amount <= 0n) {
    throw new Error('Bridge amount must be positive');
  }

  return {
    sourceChain: info.chain,
    sourceDomain: info.cctpDomain,
    sourceUsdcContract: info.usdcAddress,
    destinationChain: 'stellar',
    destinationWallet: params.destinationWallet,
    amountUsdcMicros: amount.toString(),
    ...(params.taskId ? { taskId: params.taskId } : {}),
  };
}
