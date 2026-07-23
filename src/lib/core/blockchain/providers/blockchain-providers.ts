/**
 * BlockchainSettlementProvider — chain-agnostic interface
 *
 * Implementations: Stellar (production architecture), Ethereum, Base, Solana (mocks)
 * Blockchain remains invisible to normal users.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { auditService } from "../../audit/audit-service";

// ============================================================================
// INTERFACES
// ============================================================================

export interface BlockchainWalletInfo {
  address: string;
  publicKey: string;
  network: string;
  custodyType: "MANAGED" | "EXTERNAL";
}

export interface BlockchainBalance {
  address: string;
  network: string;
  balances: { assetCode: string; amount: string }[];
}

export interface MintResult {
  txHash: string;
  assetCode: string;
  amount: string;
  recipientAddress: string;
  blockHeight: number;
  status: "PENDING" | "CONFIRMED" | "FAILED";
}

export interface BurnResult {
  txHash: string;
  assetCode: string;
  amount: string;
  sourceAddress: string;
  blockHeight: number;
  status: "PENDING" | "CONFIRMED" | "FAILED";
}

export interface TransferResult {
  txHash: string;
  from: string;
  to: string;
  assetCode: string;
  amount: string;
  blockHeight: number;
  status: "PENDING" | "CONFIRMED" | "FAILED";
}

export interface CollateralLockResult {
  lockTxHash: string;
  contractAddress: string;
  providerId: string;
  assetCode: string;
  amount: string;
  maxCapacity: string;
  status: "LOCKED" | "FAILED";
}

export interface SettlementResult {
  txHash: string;
  network: string;
  sourceAddress: string;
  destinationAddress: string;
  assetCode: string;
  amount: string;
  fee: string;
  blockHeight: number;
  status: "PENDING" | "CONFIRMED" | "FAILED";
}

export interface FeeEstimate {
  network: string;
  fee: string;
  currency: string;
  estimatedTimeMins: number;
}

export interface BlockchainSettlementProvider {
  readonly network: string;
  readonly displayName: string;
  readonly networkType: string;
  readonly isTestnet: boolean;

  createWallet(custodyType?: "MANAGED" | "EXTERNAL"): Promise<BlockchainWalletInfo>;
  getBalance(address: string): Promise<BlockchainBalance>;
  mintAsset(input: { assetCode: string; amount: string; recipientAddress: string }): Promise<MintResult>;
  burnAsset(input: { assetCode: string; amount: string; sourceAddress: string }): Promise<BurnResult>;
  transferAsset(input: { from: string; to: string; assetCode: string; amount: string }): Promise<TransferResult>;
  lockCollateral(input: { providerId: string; assetCode: string; amount: string; ratio: number }): Promise<CollateralLockResult>;
  releaseCollateral(input: { lockTxHash: string }): Promise<{ released: boolean; txHash: string }>;
  createSettlementTransaction(input: { from: string; to: string; assetCode: string; amount: string }): Promise<SettlementResult>;
  getTransactionStatus(txHash: string): Promise<{ status: "PENDING" | "CONFIRMED" | "FAILED"; blockHeight?: number }>;
  estimateFee(assetCode: string, amount: string): Promise<FeeEstimate>;
}

// ============================================================================
// MOCK: STELLAR (production architecture, mock implementation)
// ============================================================================

function mockTxHash(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function mockAddress(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
}

export class StellarSettlementProvider implements BlockchainSettlementProvider {
  readonly network = "stellar";
  readonly displayName = "Stellar";
  readonly networkType = "STELLAR";
  readonly isTestnet = true;

  async createWallet(custodyType: "MANAGED" | "EXTERNAL" = "MANAGED"): Promise<BlockchainWalletInfo> {
    return {
      address: mockAddress("G"),
      publicKey: mockAddress("G"),
      network: this.network,
      custodyType,
    };
  }

  async getBalance(address: string): Promise<BlockchainBalance> {
    return {
      address,
      network: this.network,
      balances: [
        { assetCode: "tGHS", amount: "150000" },
        { assetCode: "tNGN", amount: "500000" },
        { assetCode: "tUSD", amount: "10000" },
        { assetCode: "XLM", amount: "500" },
      ],
    };
  }

  async mintAsset(input: { assetCode: string; amount: string; recipientAddress: string }): Promise<MintResult> {
    const txHash = mockTxHash("stellar_mint");
    await auditService.log({ action: "blockchain.mint_stellar", resource: "blockchain_transaction", metadata: { txHash, assetCode: input.assetCode, amount: input.amount, recipient: input.recipientAddress } });
    return { txHash, assetCode: input.assetCode, amount: input.amount, recipientAddress: input.recipientAddress, blockHeight: Math.floor(Math.random() * 1000000) + 40000000, status: "CONFIRMED" };
  }

  async burnAsset(input: { assetCode: string; amount: string; sourceAddress: string }): Promise<BurnResult> {
    const txHash = mockTxHash("stellar_burn");
    return { txHash, assetCode: input.assetCode, amount: input.amount, sourceAddress: input.sourceAddress, blockHeight: Math.floor(Math.random() * 1000000) + 40000000, status: "CONFIRMED" };
  }

  async transferAsset(input: { from: string; to: string; assetCode: string; amount: string }): Promise<TransferResult> {
    const txHash = mockTxHash("stellar_xfer");
    return { txHash, from: input.from, to: input.to, assetCode: input.assetCode, amount: input.amount, blockHeight: Math.floor(Math.random() * 1000000) + 40000000, status: "CONFIRMED" };
  }

  async lockCollateral(input: { providerId: string; assetCode: string; amount: string; ratio: number }): Promise<CollateralLockResult> {
    const txHash = mockTxHash("stellar_lock");
    const contractAddress = mockAddress("C");
    const maxCapacity = String(Math.floor(Number(input.amount) * input.ratio));
    return { lockTxHash: txHash, contractAddress, providerId: input.providerId, assetCode: input.assetCode, amount: input.amount, maxCapacity, status: "LOCKED" };
  }

  async releaseCollateral(input: { lockTxHash: string }): Promise<{ released: boolean; txHash: string }> {
    return { released: true, txHash: mockTxHash("stellar_unlock") };
  }

  async createSettlementTransaction(input: { from: string; to: string; assetCode: string; amount: string }): Promise<SettlementResult> {
    const txHash = mockTxHash("stellar_settle");
    return { txHash, network: this.network, sourceAddress: input.from, destinationAddress: input.to, assetCode: input.assetCode, amount: input.amount, fee: "0.01", blockHeight: Math.floor(Math.random() * 1000000) + 40000000, status: "CONFIRMED" };
  }

  async getTransactionStatus(txHash: string): Promise<{ status: "PENDING" | "CONFIRMED" | "FAILED"; blockHeight?: number }> {
    return { status: "CONFIRMED", blockHeight: Math.floor(Math.random() * 1000000) + 40000000 };
  }

  async estimateFee(assetCode: string, amount: string): Promise<FeeEstimate> {
    return { network: this.network, fee: "0.01", currency: "XLM", estimatedTimeMins: 1 };
  }
}

// ============================================================================
// MOCK: ETHEREUM
// ============================================================================

export class EthereumSettlementProvider implements BlockchainSettlementProvider {
  readonly network = "ethereum";
  readonly displayName = "Ethereum";
  readonly networkType = "ETHEREUM";
  readonly isTestnet = true;

  async createWallet(custodyType: "MANAGED" | "EXTERNAL" = "MANAGED"): Promise<BlockchainWalletInfo> {
    return { address: `0x${Math.random().toString(16).slice(2, 42)}`, publicKey: `0x${Math.random().toString(16).slice(2, 42)}`, network: this.network, custodyType };
  }

  async getBalance(address: string): Promise<BlockchainBalance> {
    return { address, network: this.network, balances: [{ assetCode: "tUSD", amount: "50000" }, { assetCode: "ETH", amount: "10" }] };
  }

  async mintAsset(input: { assetCode: string; amount: string; recipientAddress: string }): Promise<MintResult> {
    return { txHash: mockTxHash("eth_mint"), assetCode: input.assetCode, amount: input.amount, recipientAddress: input.recipientAddress, blockHeight: 19000000, status: "CONFIRMED" };
  }

  async burnAsset(input: { assetCode: string; amount: string; sourceAddress: string }): Promise<BurnResult> {
    return { txHash: mockTxHash("eth_burn"), assetCode: input.assetCode, amount: input.amount, sourceAddress: input.sourceAddress, blockHeight: 19000000, status: "CONFIRMED" };
  }

  async transferAsset(input: { from: string; to: string; assetCode: string; amount: string }): Promise<TransferResult> {
    return { txHash: mockTxHash("eth_xfer"), from: input.from, to: input.to, assetCode: input.assetCode, amount: input.amount, blockHeight: 19000000, status: "CONFIRMED" };
  }

  async lockCollateral(input: { providerId: string; assetCode: string; amount: string; ratio: number }): Promise<CollateralLockResult> {
    return { lockTxHash: mockTxHash("eth_lock"), contractAddress: `0x${Math.random().toString(16).slice(2, 42)}`, providerId: input.providerId, assetCode: input.assetCode, amount: input.amount, maxCapacity: String(Math.floor(Number(input.amount) * input.ratio)), status: "LOCKED" };
  }

  async releaseCollateral(input: { lockTxHash: string }): Promise<{ released: boolean; txHash: string }> {
    return { released: true, txHash: mockTxHash("eth_unlock") };
  }

  async createSettlementTransaction(input: { from: string; to: string; assetCode: string; amount: string }): Promise<SettlementResult> {
    return { txHash: mockTxHash("eth_settle"), network: this.network, sourceAddress: input.from, destinationAddress: input.to, assetCode: input.assetCode, amount: input.amount, fee: "5.00", blockHeight: 19000000, status: "CONFIRMED" };
  }

  async getTransactionStatus(): Promise<{ status: "PENDING" | "CONFIRMED" | "FAILED"; blockHeight?: number }> {
    return { status: "CONFIRMED", blockHeight: 19000000 };
  }

  async estimateFee(): Promise<FeeEstimate> {
    return { network: this.network, fee: "5.00", currency: "ETH", estimatedTimeMins: 3 };
  }
}

// ============================================================================
// MOCK: SOLANA
// ============================================================================

export class SolanaSettlementProvider implements BlockchainSettlementProvider {
  readonly network = "solana";
  readonly displayName = "Solana";
  readonly networkType = "SOLANA";
  readonly isTestnet = true;

  async createWallet(custodyType: "MANAGED" | "EXTERNAL" = "MANAGED"): Promise<BlockchainWalletInfo> {
    return { address: mockAddress("So"), publicKey: mockAddress("So"), network: this.network, custodyType };
  }

  async getBalance(address: string): Promise<BlockchainBalance> {
    return { address, network: this.network, balances: [{ assetCode: "tUSD", amount: "30000" }, { assetCode: "SOL", amount: "50" }] };
  }

  async mintAsset(input: { assetCode: string; amount: string; recipientAddress: string }): Promise<MintResult> {
    return { txHash: mockTxHash("sol_mint"), assetCode: input.assetCode, amount: input.amount, recipientAddress: input.recipientAddress, blockHeight: 250000000, status: "CONFIRMED" };
  }

  async burnAsset(input: { assetCode: string; amount: string; sourceAddress: string }): Promise<BurnResult> {
    return { txHash: mockTxHash("sol_burn"), assetCode: input.assetCode, amount: input.amount, sourceAddress: input.sourceAddress, blockHeight: 250000000, status: "CONFIRMED" };
  }

  async transferAsset(input: { from: string; to: string; assetCode: string; amount: string }): Promise<TransferResult> {
    return { txHash: mockTxHash("sol_xfer"), from: input.from, to: input.to, assetCode: input.assetCode, amount: input.amount, blockHeight: 250000000, status: "CONFIRMED" };
  }

  async lockCollateral(input: { providerId: string; assetCode: string; amount: string; ratio: number }): Promise<CollateralLockResult> {
    return { lockTxHash: mockTxHash("sol_lock"), contractAddress: mockAddress("So"), providerId: input.providerId, assetCode: input.assetCode, amount: input.amount, maxCapacity: String(Math.floor(Number(input.amount) * input.ratio)), status: "LOCKED" };
  }

  async releaseCollateral(input: { lockTxHash: string }): Promise<{ released: boolean; txHash: string }> {
    return { released: true, txHash: mockTxHash("sol_unlock") };
  }

  async createSettlementTransaction(input: { from: string; to: string; assetCode: string; amount: string }): Promise<SettlementResult> {
    return { txHash: mockTxHash("sol_settle"), network: this.network, sourceAddress: input.from, destinationAddress: input.to, assetCode: input.assetCode, amount: input.amount, fee: "0.001", blockHeight: 250000000, status: "CONFIRMED" };
  }

  async getTransactionStatus(): Promise<{ status: "PENDING" | "CONFIRMED" | "FAILED"; blockHeight?: number }> {
    return { status: "CONFIRMED", blockHeight: 250000000 };
  }

  async estimateFee(): Promise<FeeEstimate> {
    return { network: this.network, fee: "0.001", currency: "SOL", estimatedTimeMins: 1 };
  }
}

// ============================================================================
// REGISTRY
// ============================================================================

const blockchainProviders = new Map<string, BlockchainSettlementProvider>();

export function registerBlockchainProvider(provider: BlockchainSettlementProvider): void {
  blockchainProviders.set(provider.network, provider);
}

export function getBlockchainProvider(network: string): BlockchainSettlementProvider {
  const p = blockchainProviders.get(network);
  if (!p) throw new Error(`Blockchain provider not registered: ${network}`);
  return p;
}

export function listBlockchainProviders(): BlockchainSettlementProvider[] {
  return Array.from(blockchainProviders.values());
}

// Auto-register
registerBlockchainProvider(new StellarSettlementProvider());
registerBlockchainProvider(new EthereumSettlementProvider());
registerBlockchainProvider(new SolanaSettlementProvider());
