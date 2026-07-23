/**
 * WalletService — multi-currency, multi-asset wallets
 *
 * Supports: Customer, Merchant, Liquidity Provider, Reserve, Treasury wallets.
 * Balances: available, pending, locked — per currency/asset.
 *
 * Wallets are backed by ledger accounts. Balance changes go through the ledger.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  WalletOwnerType,
  AssetType,
  type WalletInfo,
  type WalletBalanceInfo,
} from "../../packages/shared/m4";
import { ledgerService } from "../ledger/ledger-service";
import { LedgerAccountType } from "../../packages/shared/m4";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const WALLET_EVENTS = {
  WALLET_CREATED: "wallet.created",
  BALANCE_CREDITED: "wallet.balance_credited",
  BALANCE_DEBITED: "wallet.balance_debited",
  BALANCE_LOCKED: "wallet.balance_locked",
} as const;

function toBalanceInfo(row: {
  id: string; walletId: string; currency: string; assetType: string;
  available: string; pending: string; locked: string;
}): WalletBalanceInfo {
  return {
    id: row.id,
    walletId: row.walletId,
    currency: row.currency,
    assetType: row.assetType,
    available: row.available,
    pending: row.pending,
    locked: row.locked,
  };
}

function toWalletInfo(row: {
  id: string; ownerId: string; ownerType: string; label: string; isActive: boolean;
  createdAt: Date; balances: { id: string; walletId: string; currency: string; assetType: string; available: string; pending: string; locked: string }[];
}): WalletInfo {
  return {
    id: row.id,
    ownerId: row.ownerId,
    ownerType: row.ownerType as WalletOwnerType,
    label: row.label,
    isActive: row.isActive,
    balances: row.balances.map(toBalanceInfo),
    createdAt: row.createdAt.toISOString(),
  };
}

export class WalletService {
  async create(input: {
    ownerId: string;
    ownerType: WalletOwnerType;
    label?: string;
  }): Promise<WalletInfo> {
    const wallet = await db.wallet.create({
      data: {
        ownerId: input.ownerId,
        ownerType: input.ownerType,
        label: input.label ?? "Primary",
      },
      include: { balances: true },
    });

    const bus = getEventBus();
    await bus.publish(WALLET_EVENTS.WALLET_CREATED, { walletId: wallet.id, ownerType: input.ownerType }, { walletId: wallet.id });
    await auditService.log({ action: "wallet.created", resource: "wallet", metadata: { walletId: wallet.id, ownerType: input.ownerType } });

    return toWalletInfo(wallet);
  }

  async getById(id: string): Promise<WalletInfo | null> {
    const wallet = await db.wallet.findUnique({ where: { id }, include: { balances: true } });
    return wallet ? toWalletInfo(wallet) : null;
  }

  async getByOwner(ownerId: string, ownerType: WalletOwnerType): Promise<WalletInfo | null> {
    const wallet = await db.wallet.findFirst({ where: { ownerId, ownerType }, include: { balances: true } });
    return wallet ? toWalletInfo(wallet) : null;
  }

  async list(filters?: { ownerType?: WalletOwnerType }): Promise<WalletInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.ownerType) where.ownerType = filters.ownerType;
    const wallets = await db.wallet.findMany({ where, include: { balances: true }, orderBy: { createdAt: "desc" } });
    return wallets.map(toWalletInfo);
  }

  /**
   * Get or create a balance record for a currency.
   */
  async getOrCreateBalance(walletId: string, currency: string, assetType: AssetType = AssetType.FIAT): Promise<WalletBalanceInfo> {
    const existing = await db.walletBalance.findUnique({ where: { walletId_currency: { walletId, currency } } });
    if (existing) return toBalanceInfo(existing);

    const balance = await db.walletBalance.create({
      data: { walletId, currency, assetType },
    });

    // Create a ledger account for this wallet+currency
    const wallet = await db.wallet.findUnique({ where: { id: walletId } });
    if (wallet) {
      await ledgerService.createAccount({
        code: `wallet:${walletId}:${currency}`,
        type: LedgerAccountType.ASSET,
        ownerId: walletId,
        ownerType: "WALLET",
        currency,
      });
    }

    return toBalanceInfo(balance);
  }

  /**
   * Credit a wallet (increase available balance).
   * Also posts a ledger transaction.
   */
  async credit(input: {
    walletId: string;
    currency: string;
    amount: string;
    description?: string;
    reference: string;
    sourceWalletId?: string; // if internal transfer, the source
  }): Promise<WalletBalanceInfo> {
    const amount = Number(input.amount);
    if (amount <= 0) throw new Error("Amount must be positive");

    const balance = await this.getOrCreateBalance(input.walletId, input.currency);
    const updated = await db.walletBalance.update({
      where: { id: balance.id },
      data: { available: String(Number(balance.available) + amount) },
    });

    // Record wallet transaction
    await db.walletTransaction.create({
      data: {
        walletId: input.walletId,
        type: "CREDIT",
        amount: input.amount,
        currency: input.currency,
        description: input.description ?? "Credit",
        reference: input.reference,
        status: "SETTLED",
      },
    });

    // Post ledger entry (credit the wallet's asset account)
    const walletAccount = await ledgerService.getAccountByCode(`wallet:${input.walletId}:${input.currency}`);
    if (walletAccount) {
      if (input.sourceWalletId) {
        // Internal transfer: debit source, credit destination
        const sourceAccount = await ledgerService.getAccountByCode(`wallet:${input.sourceWalletId}:${input.currency}`);
        if (sourceAccount) {
          await ledgerService.postTransaction({
            reference: input.reference,
            description: input.description ?? "Internal transfer",
            debitAccountId: sourceAccount.id,
            creditAccountId: walletAccount.id,
            amount: input.amount,
            currency: input.currency,
          });
        }
        // Also debit the source wallet's balance
        const sourceBalance = await this.getOrCreateBalance(input.sourceWalletId, input.currency);
        await db.walletBalance.update({
          where: { id: sourceBalance.id },
          data: { available: String(Math.max(0, Number(sourceBalance.available) - amount)) },
        });
        // Record source wallet transaction
        await db.walletTransaction.create({
          data: {
            walletId: input.sourceWalletId,
            type: "DEBIT",
            amount: input.amount,
            currency: input.currency,
            description: input.description ?? "Transfer sent",
            reference: input.reference,
            status: "SETTLED",
          },
        });
      } else {
        // External credit: debit a clearing/treasury account, credit wallet
        const treasuryAccount = await this.getOrCreateTreasuryAccount(input.currency);
        await ledgerService.postTransaction({
          reference: input.reference,
          description: input.description ?? "External credit",
          debitAccountId: treasuryAccount.id,
          creditAccountId: walletAccount.id,
          amount: input.amount,
          currency: input.currency,
        });
      }
    }

    const bus = getEventBus();
    await bus.publish(WALLET_EVENTS.BALANCE_CREDITED, { walletId: input.walletId, amount: input.amount, currency: input.currency }, { walletId: input.walletId });

    return toBalanceInfo(updated);
  }

  /**
   * Debit a wallet (decrease available balance).
   */
  async debit(input: {
    walletId: string;
    currency: string;
    amount: string;
    description?: string;
    reference: string;
    destinationWalletId?: string;
  }): Promise<WalletBalanceInfo> {
    const amount = Number(input.amount);
    if (amount <= 0) throw new Error("Amount must be positive");

    const balance = await this.getOrCreateBalance(input.walletId, input.currency);
    if (Number(balance.available) < amount) {
      throw new Error(`Insufficient balance: ${balance.available} < ${amount} ${input.currency}`);
    }

    const updated = await db.walletBalance.update({
      where: { id: balance.id },
      data: { available: String(Number(balance.available) - amount) },
    });

    await db.walletTransaction.create({
      data: {
        walletId: input.walletId,
        type: "DEBIT",
        amount: input.amount,
        currency: input.currency,
        description: input.description ?? "Debit",
        reference: input.reference,
        status: "SETTLED",
      },
    });

    // Post ledger entry (debit the wallet's asset account)
    const walletAccount = await ledgerService.getAccountByCode(`wallet:${input.walletId}:${input.currency}`);
    if (walletAccount) {
      if (input.destinationWalletId) {
        const destAccount = await ledgerService.getAccountByCode(`wallet:${input.destinationWalletId}:${input.currency}`);
        if (destAccount) {
          await ledgerService.postTransaction({
            reference: input.reference,
            description: input.description ?? "Internal transfer",
            debitAccountId: walletAccount.id,
            creditAccountId: destAccount.id,
            amount: input.amount,
            currency: input.currency,
          });
        }
      } else {
        // External debit: debit wallet, credit treasury
        const treasuryAccount = await this.getOrCreateTreasuryAccount(input.currency);
        await ledgerService.postTransaction({
          reference: input.reference,
          description: input.description ?? "External debit",
          debitAccountId: walletAccount.id,
          creditAccountId: treasuryAccount.id,
          amount: input.amount,
          currency: input.currency,
        });
      }
    }

    const bus = getEventBus();
    await bus.publish(WALLET_EVENTS.BALANCE_DEBITED, { walletId: input.walletId, amount: input.amount, currency: input.currency }, { walletId: input.walletId });

    return toBalanceInfo(updated);
  }

  /**
   * Lock balance (move from available to locked).
   */
  async lock(walletId: string, currency: string, amount: string): Promise<WalletBalanceInfo> {
    const balance = await this.getOrCreateBalance(walletId, currency);
    const amt = Number(amount);
    if (Number(balance.available) < amt) throw new Error("Insufficient available balance to lock");

    const updated = await db.walletBalance.update({
      where: { id: balance.id },
      data: {
        available: String(Number(balance.available) - amt),
        locked: String(Number(balance.locked) + amt),
      },
    });

    const bus = getEventBus();
    await bus.publish(WALLET_EVENTS.BALANCE_LOCKED, { walletId, amount, currency }, { walletId });

    return toBalanceInfo(updated);
  }

  /**
   * Unlock balance (move from locked back to available).
   */
  async unlock(walletId: string, currency: string, amount: string): Promise<WalletBalanceInfo> {
    const balance = await this.getOrCreateBalance(walletId, currency);
    const amt = Number(amount);
    const updated = await db.walletBalance.update({
      where: { id: balance.id },
      data: {
        available: String(Number(balance.available) + amt),
        locked: String(Math.max(0, Number(balance.locked) - amt)),
      },
    });
    return toBalanceInfo(updated);
  }

  /**
   * Deduct from locked balance (settlement executed).
   */
  async deductLocked(walletId: string, currency: string, amount: string): Promise<WalletBalanceInfo> {
    const balance = await this.getOrCreateBalance(walletId, currency);
    const updated = await db.walletBalance.update({
      where: { id: balance.id },
      data: {
        locked: String(Math.max(0, Number(balance.locked) - Number(amount))),
      },
    });
    return toBalanceInfo(updated);
  }

  async getBalances(walletId: string): Promise<WalletBalanceInfo[]> {
    const balances = await db.walletBalance.findMany({ where: { walletId } });
    return balances.map(toBalanceInfo);
  }

  async getTransactions(walletId: string, limit = 20) {
    const txns = await db.walletTransaction.findMany({ where: { walletId }, orderBy: { createdAt: "desc" }, take: limit });
    return txns.map((t) => ({
      id: t.id,
      walletId: t.walletId,
      type: t.type,
      amount: t.amount,
      currency: t.currency,
      description: t.description,
      reference: t.reference,
      status: t.status,
      createdAt: t.createdAt.toISOString(),
    }));
  }

  private async getOrCreateTreasuryAccount(currency: string) {
    const code = `treasury:clearing:${currency}`;
    let account = await ledgerService.getAccountByCode(code);
    if (!account) {
      const result = await ledgerService.createAccount({
        code,
        type: LedgerAccountType.ASSET,
        ownerType: "TREASURY",
        currency,
      });
      account = await ledgerService.getAccountById(result.id);
    }
    return account!;
  }
}

export const walletService = new WalletService();
export { WALLET_EVENTS };
