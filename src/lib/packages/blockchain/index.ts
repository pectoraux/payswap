/**
 * @payswap/blockchain — Blockchain abstraction layer
 *
 * Blockchain remains invisible to PaySwap users. This package defines
 * provider interfaces that future milestones implement for Stellar,
 * Ethereum, and other chains. No contracts are deployed here.
 */

import { BlockchainNetwork, Asset } from "../shared";

// ============================================================================
// PROVIDER INTERFACE
// ============================================================================

export interface SettlementRequest {
  network: BlockchainNetwork;
  asset: Asset;
  amount: string; // base units (smallest denomination)
  destination: string;
  memo?: string;
  metadata?: Record<string, unknown>;
}

export interface SettlementResult {
  txHash: string;
  network: BlockchainNetwork;
  status: "PENDING" | "CONFIRMED" | "FAILED";
  blockHeight?: number;
}

export interface TransactionStatus {
  txHash: string;
  network: BlockchainNetwork;
  status: "PENDING" | "CONFIRMED" | "FAILED";
  confirmations: number;
  blockHeight?: number;
}

export interface BlockchainProvider {
  readonly network: BlockchainNetwork;

  /** Create a settlement transaction (e.g. send asset on-chain) */
  createSettlement(request: SettlementRequest): Promise<SettlementResult>;

  /** Confirm a transaction by hash */
  confirmTransaction(txHash: string): Promise<TransactionStatus>;

  /** Get current status of a transaction */
  getStatus(txHash: string): Promise<TransactionStatus>;
}

// ============================================================================
// REGISTRY (future providers register here)
// ============================================================================

const providerRegistry = new Map<BlockchainNetwork, BlockchainProvider>();

export function registerBlockchainProvider(provider: BlockchainProvider): void {
  providerRegistry.set(provider.network, provider);
}

export function getBlockchainProvider(network: BlockchainNetwork): BlockchainProvider {
  const provider = providerRegistry.get(network);
  if (!provider) {
    throw new Error(`No blockchain provider registered for network: ${network}`);
  }
  return provider;
}

export function listRegisteredNetworks(): BlockchainNetwork[] {
  return Array.from(providerRegistry.keys());
}

// ============================================================================
// STUB PROVIDERS (not implemented — foundation only)
// ============================================================================

export class StellarProvider implements BlockchainProvider {
  readonly network = BlockchainNetwork.STELLAR;

  async createSettlement(): Promise<SettlementResult> {
    throw new Error("StellarProvider.createSettlement() not implemented — see Milestone 4");
  }
  async confirmTransaction(): Promise<TransactionStatus> {
    throw new Error("StellarProvider.confirmTransaction() not implemented — see Milestone 4");
  }
  async getStatus(): Promise<TransactionStatus> {
    throw new Error("StellarProvider.getStatus() not implemented — see Milestone 4");
  }
}

export class EthereumProvider implements BlockchainProvider {
  readonly network = BlockchainNetwork.ETHEREUM;

  async createSettlement(): Promise<SettlementResult> {
    throw new Error("EthereumProvider.createSettlement() not implemented — see Milestone 4");
  }
  async confirmTransaction(): Promise<TransactionStatus> {
    throw new Error("EthereumProvider.confirmTransaction() not implemented — see Milestone 4");
  }
  async getStatus(): Promise<TransactionStatus> {
    throw new Error("EthereumProvider.getStatus() not implemented — see Milestone 4");
  }
}
