/**
 * ReconciliationEngine — verifies provider state vs internal ledger
 *
 * Detects: missing settlements, duplicate payments, incorrect amounts, failed payouts.
 *
 * Compares: External provider state == Internal ledger state
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { ReconciliationStatus, type ReconciliationResult } from "../../packages/shared/m4";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const RECONCILIATION_EVENTS = {
  RECONCILED: "reconciliation.matched",
  MISMATCH: "reconciliation.mismatched",
  MISSING: "reconciliation.missing",
  DUPLICATE: "reconciliation.duplicate",
} as const;

function toInfo(row: {
  id: string; settlementId: string | null; providerReference: string | null; providerName: string;
  internalReference: string | null; status: string; expectedAmount: string | null; actualAmount: string | null;
  discrepancies: string; reconciledAt: Date | null; createdAt: Date;
}): ReconciliationResult {
  return {
    id: row.id,
    settlementId: row.settlementId,
    providerReference: row.providerReference,
    providerName: row.providerName,
    internalReference: row.internalReference,
    status: row.status as ReconciliationStatus,
    expectedAmount: row.expectedAmount,
    actualAmount: row.actualAmount,
    discrepancies: parseJsonField(row.discrepancies, {}),
    reconciledAt: row.reconciledAt ? row.reconciledAt.toISOString() : null,
  };
}

export class ReconciliationEngine {
  /**
   * Record a provider settlement record (from webhook/poll).
   */
  async recordProviderSettlement(input: {
    providerName: string;
    providerReference: string;
    amount: string;
    currency: string;
    status: string;
    metadata?: Record<string, unknown>;
  }) {
    const existing = await db.providerSettlementRecord.findUnique({ where: { providerReference: input.providerReference } });
    if (existing) return existing;

    const record = await db.providerSettlementRecord.create({
      data: {
        providerName: input.providerName,
        providerReference: input.providerReference,
        amount: input.amount,
        currency: input.currency,
        status: input.status,
        metadata: safeJsonStringify(input.metadata ?? {}),
      },
    });

    // Auto-reconcile against any settlement with this provider reference
    await this.reconcileByProviderReference(input.providerReference);

    return record;
  }

  /**
   * Reconcile a specific settlement against its provider record.
   */
  async reconcile(settlementId: string): Promise<ReconciliationResult> {
    const settlement = await db.settlement.findUnique({ where: { id: settlementId } });
    if (!settlement) throw new Error("Settlement not found");

    const providerRecord = settlement.providerReference
      ? await db.providerSettlementRecord.findUnique({ where: { providerReference: settlement.providerReference } })
      : null;

    let status: ReconciliationStatus;
    let discrepancies: Record<string, unknown> = {};
    let actualAmount: string | null = null;

    if (!providerRecord) {
      status = ReconciliationStatus.MISSING;
      discrepancies = { issue: "No provider record found for this settlement" };
    } else {
      actualAmount = providerRecord.amount;
      const expected = Number(settlement.amount);
      const actual = Number(providerRecord.amount);

      if (actual !== expected) {
        status = ReconciliationStatus.MISMATCHED;
        discrepancies = { expected: settlement.amount, actual: providerRecord.amount, difference: String(actual - expected) };
      } else {
        status = ReconciliationStatus.MATCHED;
      }
    }

    // Check for duplicates (same provider reference on multiple settlements)
    if (settlement.providerReference) {
      const duplicateCount = await db.settlement.count({ where: { providerReference: settlement.providerReference } });
      if (duplicateCount > 1) {
        status = ReconciliationStatus.DUPLICATE;
        discrepancies = { ...discrepancies, duplicateCount };
      }
    }

    const recon = await db.settlementReconciliation.create({
      data: {
        settlementId,
        providerReference: settlement.providerReference,
        providerName: settlement.providerName ?? "unknown",
        internalReference: settlement.id,
        status,
        expectedAmount: settlement.amount,
        actualAmount,
        discrepancies: safeJsonStringify(discrepancies),
        reconciledAt: new Date(),
      },
    });

    const bus = getEventBus();
    const eventMap: Record<ReconciliationStatus, string> = {
      [ReconciliationStatus.MATCHED]: RECONCILIATION_EVENTS.RECONCILED,
      [ReconciliationStatus.MISMATCHED]: RECONCILIATION_EVENTS.MISMATCH,
      [ReconciliationStatus.MISSING]: RECONCILIATION_EVENTS.MISSING,
      [ReconciliationStatus.DUPLICATE]: RECONCILIATION_EVENTS.DUPLICATE,
    };
    await bus.publish(eventMap[status], { settlementId, status }, { reconciliationId: recon.id });
    await auditService.log({ action: "reconciliation.checked", resource: "settlement_reconciliation", metadata: { settlementId, status } });

    return toInfo(recon);
  }

  async reconcileByProviderReference(providerReference: string): Promise<ReconciliationResult | null> {
    const settlement = await db.settlement.findFirst({ where: { providerReference } });
    if (!settlement) return null;
    return this.reconcile(settlement.id);
  }

  async getById(id: string): Promise<ReconciliationResult | null> {
    const row = await db.settlementReconciliation.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { status?: ReconciliationStatus; limit?: number }): Promise<ReconciliationResult[]> {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    const rows = await db.settlementReconciliation.findMany({ where, orderBy: { createdAt: "desc" }, take: Math.min(filters?.limit ?? 50, 200) });
    return rows.map(toInfo);
  }

  /**
   * Run a full reconciliation sweep across all settlements.
   */
  async sweep(): Promise<{ total: number; matched: number; mismatched: number; missing: number; duplicate: number }> {
    const settlements = await db.settlement.findMany({ where: { status: "SETTLED" } });
    let matched = 0, mismatched = 0, missing = 0, duplicate = 0;

    for (const s of settlements) {
      try {
        const result = await this.reconcile(s.id);
        switch (result.status) {
          case ReconciliationStatus.MATCHED: matched++; break;
          case ReconciliationStatus.MISMATCHED: mismatched++; break;
          case ReconciliationStatus.MISSING: missing++; break;
          case ReconciliationStatus.DUPLICATE: duplicate++; break;
        }
      } catch (e) {
        missing++;
      }
    }

    return { total: settlements.length, matched, mismatched, missing, duplicate };
  }

  async getStats() {
    const all = await db.settlementReconciliation.findMany();
    return {
      total: all.length,
      matched: all.filter((r) => r.status === "MATCHED").length,
      mismatched: all.filter((r) => r.status === "MISMATCHED").length,
      missing: all.filter((r) => r.status === "MISSING").length,
      duplicate: all.filter((r) => r.status === "DUPLICATE").length,
    };
  }
}

export const reconciliationEngine = new ReconciliationEngine();
export { RECONCILIATION_EVENTS };
