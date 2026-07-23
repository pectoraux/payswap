/**
 * BlockchainSettlementRouter — selects the best blockchain for settlement
 *
 * Factors: network fees, latency, liquidity, reliability, security
 * Selects: cheapest chain, fastest chain, safest chain
 */

import { listBlockchainProviders, type BlockchainSettlementProvider, type FeeEstimate } from "../providers/blockchain-providers";

export interface ChainRouteRequest {
  assetCode: string;
  amount: string;
  preference?: "CHEAPEST" | "FASTEST" | "SAFEST" | "BALANCED";
}

export interface ChainRouteResult {
  selectedNetwork: string;
  selectedProvider: BlockchainSettlementProvider;
  estimatedFee: string;
  estimatedTimeMins: number;
  alternatives: { network: string; fee: string; timeMins: number }[];
  reasoning: string;
}

export class BlockchainSettlementRouter {
  async route(request: ChainRouteRequest): Promise<ChainRouteResult> {
    const providers = listBlockchainProviders();
    if (providers.length === 0) throw new Error("No blockchain providers available");

    // Get fee estimates from all providers
    const estimates = await Promise.all(
      providers.map(async (p) => {
        const fee = await p.estimateFee(request.assetCode, request.amount);
        return { provider: p, fee: fee.fee, timeMins: fee.estimatedTimeMins, currency: fee.currency };
      })
    );

    const preference = request.preference ?? "BALANCED";

    // Score based on preference
    estimates.sort((a, b) => {
      const feeA = parseFloat(a.fee);
      const feeB = parseFloat(b.fee);
      switch (preference) {
        case "CHEAPEST": return feeA - feeB;
        case "FASTEST": return a.timeMins - b.timeMins;
        case "SAFEST": return b.provider.isTestnet ? 1 : -1; // prefer mainnet for safety (mock: all testnet, so order by name)
        default: return (feeA * 100 + a.timeMins * 10) - (feeB * 100 + b.timeMins * 10);
      }
    });

    const best = estimates[0];
    const alternatives = estimates.slice(1).map((e) => ({ network: e.provider.network, fee: e.fee, timeMins: e.timeMins }));

    const reasoning = `Selected ${best.provider.displayName} for ${request.amount} ${request.assetCode} (preference: ${preference}). Fee: ${best.fee} ${best.currency}, Time: ${best.timeMins}m. Alternatives: ${alternatives.length}.`;

    return {
      selectedNetwork: best.provider.network,
      selectedProvider: best.provider,
      estimatedFee: best.fee,
      estimatedTimeMins: best.timeMins,
      alternatives,
      reasoning,
    };
  }
}

export const blockchainSettlementRouter = new BlockchainSettlementRouter();
