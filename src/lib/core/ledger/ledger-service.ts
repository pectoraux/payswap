/**
 * LedgerService — double-entry accounting system
 *
 * Every movement produces: Debit Account A, Credit Account B.
 * Never update balances directly — balances are derived from entries.
 *
 * Features: immutable entries, debit/credit balancing, idempotency,
 * currency isolation, reversal tracking, audit trail.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  LedgerAccountType,
  EntryType,
  LedgerTransactionStatus,
  type LedgerTransactionInfo,
  type LedgerEntryInfo,
} from "../../packages/shared/m4";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const LEDGER_EVENTS = {
  TRANSACTION_POSTED: "ledger.transaction_posted",
  TRANSACTION_REVERSED: "ledger.transaction_reversed",
  ACCOUNT_CREATED: "ledger.account_created",
} as const;

function toEntryInfo(row: {
  id: string; transactionId: string; accountId: string; entryType: string;
  amount: string; currency: string; createdAt: Date;
}): LedgerEntryInfo {
  return {
    id: row.id,
    transactionId: row.transactionId,
    accountId: row.accountId,
    entryType: row.entryType as EntryType,
    amount: row.amount,
    currency: row.currency,
    createdAt: row.createdAt.toISOString(),
  };
}

function toTxnInfo(row: {
  id: string; reference: string; description: string; currency: string; status: string;
  metadata: string; reversedBy: string | null; reverses: string | null;
  createdAt: Date; postedAt: Date | null; entries: { id: string; transactionId: string; accountId: string; entryType: string; amount: string; currency: string; createdAt: Date }[];
}): LedgerTransactionInfo {
  return {
    id: row.id,
    reference: row.reference,
    description: row.description,
    currency: row.currency,
    status: row.status as LedgerTransactionStatus,
    entries: row.entries.map(toEntryInfo),
    metadata: parseJsonField(row.metadata, {}),
    reversedBy: row.reversedBy,
    reverses: row.reverses,
    createdAt: row.createdAt.toISOString(),
    postedAt: row.postedAt ? row.postedAt.toISOString() : null,
  };
}

export class LedgerService {
  /**
   * Create a ledger account for a wallet, reserve, or treasury.
   */
  async createAccount(input: {
    code: string;
    type: LedgerAccountType;
    ownerId?: string;
    ownerType?: string;
    currency: string;
  }): Promise<{ id: string; code: string }> {
    const existing = await db.ledgerAccount.findUnique({ where: { code: input.code } });
    if (existing) return { id: existing.id, code: existing.code };

    const account = await db.ledgerAccount.create({
      data: {
        code: input.code,
        type: input.type,
        ownerId: input.ownerId ?? null,
        ownerType: input.ownerType ?? null,
        currency: input.currency,
      },
    });

    const bus = getEventBus();
    await bus.publish(LEDGER_EVENTS.ACCOUNT_CREATED, account, { accountId: account.id });
    return { id: account.id, code: account.code };
  }

  async getAccountById(id: string) {
    return db.ledgerAccount.findUnique({ where: { id } });
  }

  async getAccountByCode(code: string) {
    return db.ledgerAccount.findUnique({ where: { code } });
  }

  /**
   * Post a double-entry transaction. Debit one account, credit another.
   * Idempotent via reference — same reference returns the existing transaction.
   */
  async postTransaction(input: {
    reference: string;
    description?: string;
    debitAccountId: string;
    creditAccountId: string;
    amount: string;
    currency: string;
    metadata?: Record<string, unknown>;
  }): Promise<LedgerTransactionInfo> {
    // Idempotency: if reference exists, return it
    const existing = await db.ledgerTransaction.findUnique({
      where: { reference: input.reference },
      include: { entries: true },
    });
    if (existing) return toTxnInfo(existing);

    // Validate currency isolation (both accounts must match currency)
    const debitAccount = await db.ledgerAccount.findUnique({ where: { id: input.debitAccountId } });
    const creditAccount = await db.ledgerAccount.findUnique({ where: { id: input.creditAccountId } });
    if (!debitAccount) throw new Error("Debit account not found");
    if (!creditAccount) throw new Error("Credit account not found");
    if (debitAccount.currency !== input.currency) throw new Error(`Currency mismatch: debit account is ${debitAccount.currency}, transaction is ${input.currency}`);
    if (creditAccount.currency !== input.currency) throw new Error(`Currency mismatch: credit account is ${creditAccount.currency}, transaction is ${input.currency}`);

    const amount = Number(input.amount);
    if (amount <= 0) throw new Error("Amount must be positive");

    // Create transaction + entries atomically
    const txn = await db.ledgerTransaction.create({
      data: {
        reference: input.reference,
        description: input.description ?? "",
        currency: input.currency,
        status: LedgerTransactionStatus.POSTED,
        metadata: safeJsonStringify(input.metadata ?? {}),
        postedAt: new Date(),
        entries: {
          create: [
            { accountId: input.debitAccountId, entryType: EntryType.DEBIT, amount: input.amount, currency: input.currency },
            { accountId: input.creditAccountId, entryType: EntryType.CREDIT, amount: input.amount, currency: input.currency },
          ],
        },
      },
      include: { entries: true },
    });

    const info = toTxnInfo(txn);
    const bus = getEventBus();
    await bus.publish(LEDGER_EVENTS.TRANSACTION_POSTED, info, { transactionId: txn.id, reference: input.reference });

    await auditService.log({
      action: "ledger.transaction_posted",
      resource: "ledger_transaction",
      metadata: { transactionId: txn.id, reference: input.reference, amount: input.amount, currency: input.currency },
    });

    return info;
  }

  /**
   * Reverse a transaction by creating a compensating entry.
   */
  async reverseTransaction(transactionId: string, reason: string): Promise<LedgerTransactionInfo> {
    const original = await db.ledgerTransaction.findUnique({
      where: { id: transactionId },
      include: { entries: true },
    });
    if (!original) throw new Error("Transaction not found");
    if (original.status === LedgerTransactionStatus.REVERSED) throw new Error("Transaction already reversed");

    const reversalRef = `reversal_${original.reference}_${Date.now()}`;
    const debitEntry = original.entries.find((e) => e.entryType === EntryType.DEBIT)!;
    const creditEntry = original.entries.find((e) => e.entryType === EntryType.CREDIT)!;

    // Swap debit/credit for reversal
    const reversal = await db.ledgerTransaction.create({
      data: {
        reference: reversalRef,
        description: `Reversal: ${reason}`,
        currency: original.currency,
        status: LedgerTransactionStatus.POSTED,
        metadata: safeJsonStringify({ reason, reverses: transactionId }),
        reverses: transactionId,
        postedAt: new Date(),
        entries: {
          create: [
            { accountId: creditEntry.accountId, entryType: EntryType.DEBIT, amount: debitEntry.amount, currency: original.currency },
            { accountId: debitEntry.accountId, entryType: EntryType.CREDIT, amount: creditEntry.amount, currency: original.currency },
          ],
        },
      },
      include: { entries: true },
    });

    // Mark original as reversed
    await db.ledgerTransaction.update({
      where: { id: transactionId },
      data: { status: LedgerTransactionStatus.REVERSED, reversedBy: reversal.id },
    });

    const bus = getEventBus();
    await bus.publish(LEDGER_EVENTS.TRANSACTION_REVERSED, { originalId: transactionId, reversalId: reversal.id, reason }, { transactionId });

    await auditService.log({
      action: "ledger.transaction_reversed",
      resource: "ledger_transaction",
      metadata: { originalId: transactionId, reversalId: reversal.id, reason },
    });

    return toTxnInfo(reversal);
  }

  /**
   * Calculate the balance of an account by summing its entries.
   * Debit increases asset/expense accounts, credit increases liability/equity/revenue.
   */
  async getAccountBalance(accountId: string): Promise<{ balance: number; currency: string }> {
    const account = await db.ledgerAccount.findUnique({ where: { id: accountId } });
    if (!account) throw new Error("Account not found");

    const entries = await db.ledgerEntry.findMany({
      where: { accountId },
      include: { transaction: true },
    });

    // Count all entries from POSTED transactions.
    // Reversed transactions are offset by their reversal transactions (which are POSTED),
    // so both are counted and naturally net to zero.
    let balance = 0;
    for (const entry of entries) {
      if (entry.transaction.status === LedgerTransactionStatus.PENDING) continue;
      const amount = Number(entry.amount);
      if (entry.entryType === EntryType.DEBIT) {
        // Debit increases asset/expense, decreases liability/equity/revenue
        if (account.type === LedgerAccountType.ASSET || account.type === LedgerAccountType.EXPENSE) {
          balance += amount;
        } else {
          balance -= amount;
        }
      } else {
        // Credit increases liability/equity/revenue, decreases asset/expense
        if (account.type === LedgerAccountType.LIABILITY || account.type === LedgerAccountType.EQUITY || account.type === LedgerAccountType.REVENUE) {
          balance += amount;
        } else {
          balance -= amount;
        }
      }
    }

    return { balance, currency: account.currency };
  }

  async getTransaction(id: string): Promise<LedgerTransactionInfo | null> {
    const txn = await db.ledgerTransaction.findUnique({ where: { id }, include: { entries: true } });
    return txn ? toTxnInfo(txn) : null;
  }

  async getTransactionByReference(reference: string): Promise<LedgerTransactionInfo | null> {
    const txn = await db.ledgerTransaction.findUnique({ where: { reference }, include: { entries: true } });
    return txn ? toTxnInfo(txn) : null;
  }

  async listTransactions(filters?: { accountId?: string; limit?: number }): Promise<LedgerTransactionInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.accountId) {
      where.entries = { some: { accountId: filters.accountId } };
    }
    const txns = await db.ledgerTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(filters?.limit ?? 50, 200),
      include: { entries: true },
    });
    return txns.map(toTxnInfo);
  }

  /**
   * Verify the ledger is balanced (total debits == total credits per currency).
   */
  async verifyIntegrity(): Promise<{ balanced: boolean; currencies: Record<string, { debits: number; credits: number; balanced: boolean }> }> {
    const entries = await db.ledgerEntry.findMany({ include: { transaction: true } });
    const byCurrency: Record<string, { debits: number; credits: number }> = {};

    for (const entry of entries) {
      if (entry.transaction.status === LedgerTransactionStatus.PENDING) continue;
      if (!byCurrency[entry.currency]) byCurrency[entry.currency] = { debits: 0, credits: 0 };
      const amount = Number(entry.amount);
      if (entry.entryType === EntryType.DEBIT) byCurrency[entry.currency].debits += amount;
      else byCurrency[entry.currency].credits += amount;
    }

    const currencies: Record<string, { debits: number; credits: number; balanced: boolean }> = {};
    let allBalanced = true;
    for (const [cur, { debits, credits }] of Object.entries(byCurrency)) {
      const balanced = debits === credits;
      if (!balanced) allBalanced = false;
      currencies[cur] = { debits, credits, balanced };
    }

    return { balanced: allBalanced, currencies };
  }
}

export const ledgerService = new LedgerService();
export { LEDGER_EVENTS };
