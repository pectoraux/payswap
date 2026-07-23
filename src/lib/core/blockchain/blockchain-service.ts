/**
 * BlockchainService — main service for blockchain operations
 *
 * Manages: blockchain wallets, on-chain assets (Twin Tokens), collateral locks,
 * settlement transactions, transaction recording.
 *
 * Blockchain remains invisible to normal users — this service is called internally
 * by the deposit, withdrawal, and settlement flows.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { getBlockchainProvider, type BlockchainSettlementProvider } from "./providers/blockchain-providers";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const BLOCKCHAIN_EVENTS = {
  WALLET_CREATED: "blockchain.wallet_created",
  ASSET_MINTED: "blockchain.asset_minted",
  ASSET_BURNED: "blockchain.asset_burned",
  COLLATERAL_LOCKED: "blockchain.collateral_locked",
  SETTLEMENT_CREATED: "blockchain.settlement_created",
  SETTLEMENT_CONFIRMED: "blockchain.settlement_confirmed",
} as const;

export class BlockchainService {
  /**
   * Ensure a blockchain network exists in DB.
   */
  async ensureNetwork(networkName: string): Promise<string> {
    let network = await db.blockchainNetwork.findUnique({ where: { name: networkName } });
    if (!network) {
      const provider = getBlockchainProvider(networkName);
      network = await db.blockchainNetwork.create({
        data: {
          name: provider.network,
          displayName: provider.displayName,
          networkType: provider.networkType,
          isTestnet: provider.isTestnet,
          isActive: true,
          nativeCurrency: provider.network === "stellar" ? "XLM" : provider.network === "ethereum" ? "ETH" : "SOL",
        },
      });
    }
    return network.id;
  }

  /**
   * Create a blockchain wallet for a PaySwap user/merchant.
   */
  async createWallet(input: {
    network: string;
    ownerId: string;
    ownerType: string;
    paySwapWalletId?: string;
    custodyType?: "MANAGED" | "EXTERNAL";
  }): Promise<{ id: string; address: string; network: string }> {
    const networkId = await this.ensureNetwork(input.network);
    const provider = getBlockchainProvider(input.network);
    const walletInfo = await provider.createWallet(input.custodyType ?? "MANAGED");

    const wallet = await db.blockchainWallet.create({
      data: {
        networkId,
        paySwapWalletId: input.paySwapWalletId ?? null,
        ownerId: input.ownerId,
        ownerType: input.ownerType,
        address: walletInfo.address,
        publicKey: walletInfo.publicKey,
        custodyType: input.custodyType ?? "MANAGED",
        encryptedSecret: input.custodyType === "MANAGED" ? "encrypted_mock_secret" : null,
        lastSyncAt: new Date(),
      },
    });

    const bus = getEventBus();
    await bus.publish(BLOCKCHAIN_EVENTS.WALLET_CREATED, { walletId: wallet.id, address: wallet.address, network: input.network }, { walletId: wallet.id });
    await auditService.log({ action: "blockchain.wallet_created", resource: "blockchain_wallet", metadata: { walletId: wallet.id, network: input.network, ownerId: input.ownerId, custodyType: input.custodyType } });

    return { id: wallet.id, address: wallet.address, network: input.network };
  }

  async getWallet(id: string) {
    return db.blockchainWallet.findUnique({ where: { id }, include: { network: true } });
  }

  async getWalletByAddress(address: string) {
    return db.blockchainWallet.findUnique({ where: { address }, include: { network: true } });
  }

  async listWallets(filters?: { ownerId?: string; network?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.ownerId) where.ownerId = filters.ownerId;
    if (filters?.network) {
      const network = await db.blockchainNetwork.findUnique({ where: { name: filters.network } });
      if (network) where.networkId = network.id;
    }
    return db.blockchainWallet.findMany({ where, include: { network: true }, orderBy: { createdAt: "desc" }, take: 50 });
  }

  /**
   * Get balance for a blockchain wallet (calls provider).
   */
  async getBalance(walletId: string) {
    const wallet = await db.blockchainWallet.findUnique({ where: { id: walletId }, include: { network: true } });
    if (!wallet) throw new Error("Wallet not found");
    const provider = getBlockchainProvider(wallet.network.name);
    return provider.getBalance(wallet.address);
  }

  /**
   * Ensure an on-chain asset exists for a Twin Token.
   */
  async ensureOnChainAsset(tokenCode: string, network: string): Promise<string> {
    let asset = await db.onChainAsset.findUnique({ where: { twinTokenCode: tokenCode } });
    if (asset) return asset.id;

    const networkId = await this.ensureNetwork(network);
    asset = await db.onChainAsset.create({
      data: {
        networkId,
        twinTokenCode: tokenCode,
        assetName: `PaySwap ${tokenCode}`,
        assetSymbol: tokenCode,
        contractAddress: `mock_contract_${tokenCode}`,
        issuerAddress: `mock_issuer_${tokenCode}`,
        decimals: 2,
        deployedAt: new Date(),
      },
    });
    return asset.id;
  }

  /**
   * Mint Twin Tokens on-chain (called after deposit confirmation).
   */
  async mintOnChain(input: {
    tokenCode: string;
    amount: string;
    recipientAddress: string;
    network?: string;
    depositIntentId?: string;
  }): Promise<{ txHash: string; blockHeight: number; status: string }> {
    const network = input.network ?? "stellar";
    const provider = getBlockchainProvider(network);
    const result = await provider.mintAsset({
      assetCode: input.tokenCode,
      amount: input.amount,
      recipientAddress: input.recipientAddress,
    });

    const networkId = await this.ensureNetwork(network);
    const assetId = await this.ensureOnChainAsset(input.tokenCode, network);

    // Record issuance
    await db.tokenIssuance.create({
      data: {
        onChainAssetId: assetId,
        amount: input.amount,
        recipientAddress: input.recipientAddress,
        depositIntentId: input.depositIntentId ?? null,
        txHash: result.txHash,
        blockHeight: result.blockHeight,
        status: result.status,
        confirmedAt: result.status === "CONFIRMED" ? new Date() : null,
      },
    });

    // Record blockchain transaction
    await db.blockchainTransaction.create({
      data: {
        networkId,
        txHash: result.txHash,
        type: "MINT",
        status: result.status,
        amount: input.amount,
        assetCode: input.tokenCode,
        depositIntentId: input.depositIntentId ?? null,
        blockHeight: result.blockHeight,
        confirmedAt: result.status === "CONFIRMED" ? new Date() : null,
      },
    });

    // Update supply (SQLite doesn't support increment on String fields)
    const currentAsset = await db.onChainAsset.findUnique({ where: { id: assetId } });
    if (currentAsset) {
      await db.onChainAsset.update({
        where: { id: assetId },
        data: {
          totalSupply: String(Number(currentAsset.totalSupply) + Number(input.amount)),
          circulatingSupply: String(Number(currentAsset.circulatingSupply) + Number(input.amount)),
        },
      });
    }

    const bus = getEventBus();
    await bus.publish(BLOCKCHAIN_EVENTS.ASSET_MINTED, { txHash: result.txHash, tokenCode: input.tokenCode, amount: input.amount }, { txHash: result.txHash });
    await auditService.log({ action: "blockchain.minted", resource: "token_issuance", metadata: { txHash: result.txHash, tokenCode: input.tokenCode, amount: input.amount, network } });

    return { txHash: result.txHash, blockHeight: result.blockHeight, status: result.status };
  }

  /**
   * Burn Twin Tokens on-chain (called before withdrawal payout).
   */
  async burnOnChain(input: {
    tokenCode: string;
    amount: string;
    sourceAddress: string;
    network?: string;
    withdrawalIntentId?: string;
  }): Promise<{ txHash: string; blockHeight: number; status: string }> {
    const network = input.network ?? "stellar";
    const provider = getBlockchainProvider(network);
    const result = await provider.burnAsset({
      assetCode: input.tokenCode,
      amount: input.amount,
      sourceAddress: input.sourceAddress,
    });

    const networkId = await this.ensureNetwork(network);
    const assetId = await this.ensureOnChainAsset(input.tokenCode, network);

    await db.tokenBurn.create({
      data: {
        onChainAssetId: assetId,
        amount: input.amount,
        sourceAddress: input.sourceAddress,
        withdrawalIntentId: input.withdrawalIntentId ?? null,
        txHash: result.txHash,
        blockHeight: result.blockHeight,
        status: result.status,
        confirmedAt: result.status === "CONFIRMED" ? new Date() : null,
      },
    });

    await db.blockchainTransaction.create({
      data: {
        networkId,
        txHash: result.txHash,
        type: "BURN",
        status: result.status,
        amount: input.amount,
        assetCode: input.tokenCode,
        withdrawalIntentId: input.withdrawalIntentId ?? null,
        blockHeight: result.blockHeight,
        confirmedAt: result.status === "CONFIRMED" ? new Date() : null,
      },
    });

    // Update supply (SQLite doesn't support increment/decrement on String fields)
    const burnAsset = await db.onChainAsset.findUnique({ where: { id: assetId } });
    if (burnAsset) {
      await db.onChainAsset.update({
        where: { id: assetId },
        data: {
          circulatingSupply: String(Math.max(0, Number(burnAsset.circulatingSupply) - Number(input.amount))),
          burnedSupply: String(Number(burnAsset.burnedSupply) + Number(input.amount)),
        },
      });
    }

    const bus = getEventBus();
    await bus.publish(BLOCKCHAIN_EVENTS.ASSET_BURNED, { txHash: result.txHash, tokenCode: input.tokenCode, amount: input.amount }, { txHash: result.txHash });
    await auditService.log({ action: "blockchain.burned", resource: "token_burn", metadata: { txHash: result.txHash, tokenCode: input.tokenCode, amount: input.amount } });

    return { txHash: result.txHash, blockHeight: result.blockHeight, status: result.status };
  }

  /**
   * Lock collateral on-chain (for community providers).
   */
  async lockCollateral(input: {
    providerId: string;
    assetCode: string;
    amount: string;
    ratio: number;
    network?: string;
  }): Promise<{ lockId: string; lockTxHash: string; contractAddress: string; maxCapacity: string }> {
    const network = input.network ?? "stellar";
    const provider = getBlockchainProvider(network);
    const result = await provider.lockCollateral({
      providerId: input.providerId,
      assetCode: input.assetCode,
      amount: input.amount,
      ratio: input.ratio,
    });

    const networkId = await this.ensureNetwork(network);

    const lock = await db.collateralLock.create({
      data: {
        networkId,
        providerId: input.providerId,
        assetCode: input.assetCode,
        amount: input.amount,
        contractAddress: result.contractAddress,
        lockTxHash: result.lockTxHash,
        collateralRatio: input.ratio,
        maxCapacity: result.maxCapacity,
        status: "LOCKED",
        verifiedAt: new Date(),
        verificationHash: `verify_${result.lockTxHash.slice(-16)}`,
      },
    });

    const bus = getEventBus();
    await bus.publish(BLOCKCHAIN_EVENTS.COLLATERAL_LOCKED, { lockId: lock.id, providerId: input.providerId, amount: input.amount }, { lockId: lock.id });
    await auditService.log({ action: "blockchain.collateral_locked", resource: "collateral_lock", metadata: { lockId: lock.id, providerId: input.providerId, amount: input.amount, network } });

    return { lockId: lock.id, lockTxHash: result.lockTxHash, contractAddress: result.contractAddress, maxCapacity: result.maxCapacity };
  }

  /**
   * Create a blockchain settlement transaction.
   */
  async createSettlement(input: {
    from: string;
    to: string;
    assetCode: string;
    amount: string;
    network?: string;
    paymentIntentId?: string;
  }): Promise<{ settlementId: string; txHash: string; status: string }> {
    const network = input.network ?? "stellar";
    const provider = getBlockchainProvider(network);
    const result = await provider.createSettlementTransaction({
      from: input.from,
      to: input.to,
      assetCode: input.assetCode,
      amount: input.amount,
    });

    const networkId = await this.ensureNetwork(network);

    const settlement = await db.chainSettlementIntent.create({
      data: {
        networkId,
        paymentIntentId: input.paymentIntentId ?? null,
        sourceAddress: input.from,
        destinationAddress: input.to,
        assetCode: input.assetCode,
        amount: input.amount,
        settlementTxHash: result.txHash,
        blockHeight: result.blockHeight,
        status: "SETTLED",
        settledAt: new Date(),
        selectedNetwork: network,
        estimatedFee: result.fee,
      },
    });

    await db.blockchainTransaction.create({
      data: {
        networkId,
        txHash: result.txHash,
        type: "SETTLE",
        status: result.status,
        amount: input.amount,
        assetCode: input.assetCode,
        paymentIntentId: input.paymentIntentId ?? null,
        settlementIntentId: settlement.id,
        blockHeight: result.blockHeight,
        gasFee: result.fee,
        confirmedAt: result.status === "CONFIRMED" ? new Date() : null,
      },
    });

    const bus = getEventBus();
    await bus.publish(BLOCKCHAIN_EVENTS.SETTLEMENT_CONFIRMED, { settlementId: settlement.id, txHash: result.txHash }, { settlementId: settlement.id });
    await auditService.log({ action: "blockchain.settlement_created", resource: "chain_settlement_intent", metadata: { settlementId: settlement.id, txHash: result.txHash, network } });

    return { settlementId: settlement.id, txHash: result.txHash, status: result.status };
  }

  /**
   * Get blockchain transaction by hash.
   */
  async getTransaction(txHash: string) {
    return db.blockchainTransaction.findUnique({ where: { txHash }, include: { network: true } });
  }

  async listTransactions(filters?: { network?: string; type?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.type) where.type = filters.type;
    if (filters?.status) where.status = filters.status;
    if (filters?.network) {
      const network = await db.blockchainNetwork.findUnique({ where: { name: filters.network } });
      if (network) where.networkId = network.id;
    }
    return db.blockchainTransaction.findMany({ where, include: { network: true }, orderBy: { submittedAt: "desc" }, take: 50 });
  }

  /**
   * Get on-chain asset info.
   */
  async getOnChainAsset(tokenCode: string) {
    return db.onChainAsset.findUnique({ where: { twinTokenCode: tokenCode }, include: { network: true, issuances: { take: 5, orderBy: { createdAt: "desc" } }, burns: { take: 5, orderBy: { createdAt: "desc" } } } });
  }

  async listOnChainAssets() {
    return db.onChainAsset.findMany({ include: { network: true }, orderBy: { createdAt: "desc" } });
  }

  /**
   * List collateral locks.
   */
  async listCollateralLocks(filters?: { providerId?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    if (filters?.status) where.status = filters.status;
    return db.collateralLock.findMany({ where, orderBy: { lockedAt: "desc" }, take: 50 });
  }

  /**
   * List blockchain networks.
   */
  async listNetworks() {
    return db.blockchainNetwork.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  }

  /**
   * Get blockchain overview stats.
   */
  async getStats() {
    const networks = await db.blockchainNetwork.count({ where: { isActive: true } });
    const wallets = await db.blockchainWallet.count();
    const transactions = await db.blockchainTransaction.count();
    const assets = await db.onChainAsset.count();
    const collateralLocks = await db.collateralLock.count({ where: { status: "LOCKED" } });
    const settlements = await db.chainSettlementIntent.count({ where: { status: "SETTLED" } });
    const totalMinted = await db.tokenIssuance.count();
    return { networks, wallets, transactions, assets, collateralLocks, settlements, totalMinted };
  }
}

export const blockchainService = new BlockchainService();
export { BLOCKCHAIN_EVENTS };
