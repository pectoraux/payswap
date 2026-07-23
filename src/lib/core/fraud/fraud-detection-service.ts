/**
 * FraudDetectionService — fraud incident management
 *
 * Fraud types: provider disappeared, settlement timeout, double spend, fake liquidity,
 * forged verification, repeated failures, manual action, AI detected.
 *
 * Each incident has: severity, confidence, evidence, affected users, recommended action.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { FraudType, FraudSeverity, type FraudIncidentInfo, type EvidencePackage } from "../../packages/shared/m6";
import crypto from "crypto";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const FRAUD_EVENTS = {
  FRAUD_DETECTED: "fraud.detected",
  FRAUD_CONFIRMED: "fraud.confirmed",
  FRAUD_RESOLVED: "fraud.resolved",
} as const;

function toInfo(row: {
  id: string; providerId: string; fraudType: string; severity: string; confidence: number;
  description: string; status: string; affectedUsers: number; estimatedLoss: string;
  recommendedAction: string; detectedBy: string; detectedAt: Date; resolvedAt: Date | null;
}): FraudIncidentInfo {
  return {
    id: row.id,
    providerId: row.providerId,
    fraudType: row.fraudType as FraudType,
    severity: row.severity as FraudSeverity,
    confidence: row.confidence,
    description: row.description,
    status: row.status,
    affectedUsers: row.affectedUsers,
    estimatedLoss: row.estimatedLoss,
    recommendedAction: row.recommendedAction,
    detectedBy: row.detectedBy,
    detectedAt: row.detectedAt.toISOString(),
    resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
  };
}

export interface ReportFraudInput {
  providerId: string;
  fraudType: FraudType;
  severity?: FraudSeverity;
  confidence?: number;
  description: string;
  affectedUsers?: number;
  estimatedLoss?: string;
  recommendedAction?: string;
  detectedBy?: string;
  evidence?: { type: string; description: string; data?: Record<string, unknown> }[];
}

export class FraudDetectionService {
  async report(input: ReportFraudInput): Promise<FraudIncidentInfo> {
    const row = await db.fraudIncident.create({
      data: {
        providerId: input.providerId,
        fraudType: input.fraudType,
        severity: input.severity ?? FraudSeverity.HIGH,
        confidence: input.confidence ?? 0.8,
        description: input.description,
        status: "OPEN",
        affectedUsers: input.affectedUsers ?? 0,
        estimatedLoss: input.estimatedLoss ?? "0",
        recommendedAction: input.recommendedAction ?? "",
        detectedBy: input.detectedBy ?? "MANUAL",
      },
    });

    // Add evidence
    if (input.evidence) {
      for (const ev of input.evidence) {
        const evidenceHash = crypto.createHash("sha256").update(JSON.stringify(ev.data ?? { description: ev.description })).digest("hex");
        await db.fraudEvidence.create({
          data: {
            fraudIncidentId: row.id,
            evidenceType: ev.type,
            description: ev.description,
            evidenceHash,
            data: safeJsonStringify(ev.data ?? {}),
          },
        });
      }
    }

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(FRAUD_EVENTS.FRAUD_DETECTED, info, { incidentId: row.id });
    await auditService.log({ action: "fraud.detected", resource: "fraud_incident", metadata: { incidentId: row.id, providerId: input.providerId, fraudType: input.fraudType, severity: input.severity } });

    return info;
  }

  async confirm(id: string): Promise<FraudIncidentInfo> {
    const updated = await db.fraudIncident.update({ where: { id }, data: { status: "CONFIRMED" } });
    const bus = getEventBus();
    await bus.publish(FRAUD_EVENTS.FRAUD_CONFIRMED, { incidentId: id }, { incidentId: id });
    return toInfo(updated);
  }

  async resolve(id: string): Promise<FraudIncidentInfo> {
    const updated = await db.fraudIncident.update({ where: { id }, data: { status: "RESOLVED", resolvedAt: new Date() } });
    const bus = getEventBus();
    await bus.publish(FRAUD_EVENTS.FRAUD_RESOLVED, { incidentId: id }, { incidentId: id });
    return toInfo(updated);
  }

  async getById(id: string): Promise<FraudIncidentInfo | null> {
    const row = await db.fraudIncident.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { providerId?: string; status?: string; severity?: FraudSeverity }): Promise<FraudIncidentInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.providerId) where.providerId = filters.providerId;
    if (filters?.status) where.status = filters.status;
    if (filters?.severity) where.severity = filters.severity;
    const rows = await db.fraudIncident.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toInfo);
  }

  async addEvidence(incidentId: string, evidence: { type: string; description: string; data?: Record<string, unknown>; submittedBy?: string }): Promise<void> {
    const evidenceHash = crypto.createHash("sha256").update(JSON.stringify(evidence.data ?? { description: evidence.description })).digest("hex");
    await db.fraudEvidence.create({
      data: {
        fraudIncidentId: incidentId,
        evidenceType: evidence.type,
        description: evidence.description,
        evidenceHash,
        data: safeJsonStringify(evidence.data ?? {}),
        submittedBy: evidence.submittedBy ?? null,
      },
    });
  }

  async getEvidence(incidentId: string) {
    const evidence = await db.fraudEvidence.findMany({ where: { fraudIncidentId: incidentId }, orderBy: { createdAt: "desc" } });
    return evidence.map((e) => ({
      id: e.id,
      evidenceType: e.evidenceType,
      description: e.description,
      evidenceHash: e.evidenceHash,
      data: parseJsonField(e.data, {}),
      submittedBy: e.submittedBy,
      createdAt: e.createdAt.toISOString(),
    }));
  }

  /**
   * Generate an evidence package for a fraud incident.
   */
  async generateEvidencePackage(incidentId: string, affectedTransactions: string[], ledgerReferences: string[], auditLogIds: string[]): Promise<EvidencePackage> {
    const evidence = await this.getEvidence(incidentId);
    const hashes = evidence.map((e) => e.evidenceHash).join("");
    const evidenceHash = crypto.createHash("sha256").update(hashes + incidentId).digest("hex");

    return {
      incidentId,
      affectedTransactions,
      evidenceHash,
      auditLogIds,
      ledgerReferences,
      compensationProof: `proof_${incidentId}_${evidenceHash.slice(0, 16)}`,
      blockchainTxPlaceholder: null,
    };
  }
}

export const fraudDetectionService = new FraudDetectionService();
export { FRAUD_EVENTS };
