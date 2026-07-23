/**
 * ComplianceService — unified compliance framework
 *
 * Pipeline: Transaction → Country Rules → Customer Risk → AML/KYC → Sanctions → Decision → Execution → Audit
 * Decisions: APPROVED | REVIEW_REQUIRED | BLOCKED | ESCALATED
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const COMPLIANCE_EVENTS = {
  DECISION_MADE: "compliance.decision_made",
  ALERT_CREATED: "compliance.alert_created",
  VERIFICATION_COMPLETED: "compliance.verification_completed",
  SANCTIONS_MATCH: "compliance.sanctions_match",
} as const;

export enum ComplianceDecision {
  APPROVED = "APPROVED",
  REVIEW_REQUIRED = "REVIEW_REQUIRED",
  BLOCKED = "BLOCKED",
  ESCALATED = "ESCALATED",
}

export enum VerificationLevel {
  UNVERIFIED = "UNVERIFIED",
  BASIC = "BASIC",
  STANDARD = "STANDARD",
  ENHANCED = "ENHANCED",
  INSTITUTIONAL = "INSTITUTIONAL",
}

export class ComplianceService {
  // ===== IDENTITY =====
  async createIdentity(input: { entityType: string; entityId: string; country?: string }): Promise<string> {
    const existing = await db.identityProfile.findUnique({ where: { entityType_entityId: { entityType: input.entityType, entityId: input.entityId } } });
    if (existing) return existing.id;
    const profile = await db.identityProfile.create({ data: { entityType: input.entityType, entityId: input.entityId, country: input.country ?? null } });
    return profile.id;
  }

  async getIdentity(entityType: string, entityId: string) {
    return db.identityProfile.findUnique({ where: { entityType_entityId: { entityType, entityId } }, include: { kycChecks: { take: 5, orderBy: { createdAt: "desc" } }, kybChecks: { take: 5, orderBy: { createdAt: "desc" } } } });
  }

  async updateVerificationLevel(identityProfileId: string, level: string): Promise<void> {
    await db.identityProfile.update({ where: { id: identityProfileId }, data: { verificationLevel: level, verifiedAt: level !== "UNVERIFIED" ? new Date() : null, lastReviewedAt: new Date(), complianceStatus: level === "UNVERIFIED" ? "PENDING" : "COMPLIANT" } });
  }

  async listIdentities(filters?: { entityType?: string; verificationLevel?: string; complianceStatus?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.entityType) where.entityType = filters.entityType;
    if (filters?.verificationLevel) where.verificationLevel = filters.verificationLevel;
    if (filters?.complianceStatus) where.complianceStatus = filters.complianceStatus;
    return db.identityProfile.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  // ===== VERIFICATION =====
  async createVerificationRequest(input: { identityProfileId: string; provider: string; verificationType: string }): Promise<string> {
    const req = await db.verificationRequest.create({ data: { identityProfileId: input.identityProfileId, provider: input.provider, verificationType: input.verificationTypeType ?? input.verificationType } });
    return req.id;
  }

  async completeVerification(requestId: string, status: string, riskScore: number, result: Record<string, unknown>): Promise<void> {
    await db.verificationRequest.update({ where: { id: requestId }, data: { status, riskScore, result: safeJsonStringify(result), completedAt: new Date() } });
    const req = await db.verificationRequest.findUnique({ where: { id: requestId } });
    if (req && status === "APPROVED") {
      const level = req.verificationType === "BUSINESS" ? VerificationLevel.STANDARD : VerificationLevel.BASIC;
      await this.updateVerificationLevel(req.identityProfileId, level);
    }
    const bus = getEventBus();
    await bus.publish(COMPLIANCE_EVENTS.VERIFICATION_COMPLETED, { requestId, status }, { requestId });
  }

  // ===== KYC =====
  async runKYC(input: { identityProfileId: string; provider: string; checkType: string; screenedName: string; screenedCountry?: string }): Promise<{ checkId: string; status: string; matchStatus: string }> {
    // Mock KYC — auto-clear with no match
    const check = await db.kYCCheck.create({ data: { identityProfileId: input.identityProfileId, provider: input.provider, checkType: input.checkType, status: "CLEAR", matchStatus: "NO_MATCH", riskScore: 0, details: safeJsonStringify({ screenedName: input.screenedName, screenedCountry: input.screenedCountry }) } });
    return { checkId: check.id, status: "CLEAR", matchStatus: "NO_MATCH" };
  }

  // ===== KYB =====
  async runKYB(input: { identityProfileId: string; provider: string; businessName: string; registrationNumber?: string; jurisdiction?: string }): Promise<{ checkId: string; status: string }> {
    const check = await db.kYBCheck.create({ data: { identityProfileId: input.identityProfileId, provider: input.provider, businessName: input.businessName, registrationNumber: input.registrationNumber ?? null, jurisdiction: input.jurisdiction ?? null, checkType: "BUSINESS_VERIFICATION", status: "CLEAR", matchStatus: "NO_MATCH" } });
    return { checkId: check.id, status: "CLEAR" };
  }

  // ===== SANCTIONS =====
  async screenSanctions(input: { entityType: string; entityId: string; screenedName: string; screenedCountry?: string; listSource?: string }): Promise<{ checkId: string; matchStatus: string; action: string }> {
    const listSource = input.listSource ?? "OFAC";
    // Mock: no match
    const check = await db.sanctionsCheck.create({ data: { entityType: input.entityType, entityId: input.entityId, screenedName: input.screenedName, screenedCountry: input.screenedCountry ?? null, listSource, matchStatus: "NO_MATCH", matchConfidence: 0, action: "NONE" } });
    return { checkId: check.id, matchStatus: "NO_MATCH", action: "NONE" };
  }

  // ===== PEP =====
  async screenPEP(input: { entityType: string; entityId: string; screenedName: string }): Promise<{ checkId: string; isPEP: boolean }> {
    const check = await db.pEPCheck.create({ data: { entityType: input.entityType, entityId: input.entityId, screenedName: input.screenedName, isPEP: false, pepLevel: "NONE" } });
    return { checkId: check.id, isPEP: false };
  }

  // ===== AML =====
  async assessTransactionRisk(input: { paymentIntentId?: string; transactionId?: string; amount: string; currency: string; country: string; entityType: string; entityId: string }): Promise<{ riskLevel: string; riskScore: number; decision: string; factors: string[] }> {
    const amount = Number(input.amount);
    const factors: string[] = [];
    let riskScore = 0;

    // Amount check
    if (amount > 1000000) { factors.push("HIGH_AMOUNT"); riskScore += 40; }
    else if (amount > 100000) { factors.push("MEDIUM_AMOUNT"); riskScore += 20; }

    // Velocity check (mock)
    const recentIntents = await db.paymentIntent.count({ where: { createdAt: { gte: new Date(Date.now() - 3600000) } } });
    if (recentIntents > 50) { factors.push("HIGH_VELOCITY"); riskScore += 30; }

    // Country risk (mock)
    if (input.country === "XX") { factors.push("HIGH_RISK_COUNTRY"); riskScore += 50; }

    const riskLevel = riskScore >= 70 ? "CRITICAL" : riskScore >= 50 ? "HIGH" : riskScore >= 30 ? "MEDIUM" : "LOW";
    const decision = riskScore >= 70 ? ComplianceDecision.BLOCKED : riskScore >= 50 ? ComplianceDecision.ESCALATED : riskScore >= 30 ? ComplianceDecision.REVIEW_REQUIRED : ComplianceDecision.APPROVED;

    const score = await db.transactionRiskScore.create({ data: { paymentIntentId: input.paymentIntentId ?? null, transactionId: input.transactionId ?? null, riskLevel, riskScore, factors: safeJsonStringify(factors), decision, decisionReason: `Risk score ${riskScore}: ${factors.join(", ") || "none"}` } });

    await db.complianceDecision.create({ data: { entityType: input.entityType, entityId: input.entityId, paymentIntentId: input.paymentIntentId ?? null, decision, reason: `Risk score ${riskScore}`, rulesEvaluated: safeJsonStringify(factors), riskScore } });

    await db.complianceAudit.create({ data: { entityType: input.entityType, entityId: input.entityId, action: "RISK_ASSESSMENT", decision, details: safeJsonStringify({ riskScore, factors }) } });

    if (decision !== ComplianceDecision.APPROVED) {
      await db.aMLAlert.create({ data: { alertType: factors.includes("HIGH_VELOCITY") ? "VELOCITY" : factors.includes("HIGH_AMOUNT") ? "VOLUME" : "PATTERN", riskLevel, entityType: input.entityType, entityId: input.entityId, description: `Risk score ${riskScore}: ${factors.join(", ")}`, evidence: safeJsonStringify({ amount: input.amount, currency: input.currency, country: input.country }) } });
      const bus = getEventBus();
      await bus.publish(COMPLIANCE_EVENTS.ALERT_CREATED, { riskLevel, factors }, {});
    }

    return { riskLevel, riskScore, decision, factors };
  }

  // ===== COMPLIANCE RULES =====
  async createRule(input: { name: string; ruleType: string; conditions?: Record<string, unknown>; action?: string; jurisdiction?: string; entityType?: string; priority?: number }): Promise<string> {
    const rule = await db.complianceRule.create({ data: { name: input.name, ruleType: input.ruleType, conditions: safeJsonStringify(input.conditions ?? {}), action: input.action ?? ComplianceDecision.REVIEW_REQUIRED, jurisdiction: input.jurisdiction ?? null, entityType: input.entityType ?? null, priority: input.priority ?? 0 } });
    return rule.id;
  }

  async listRules() { return db.complianceRule.findMany({ where: { isActive: true }, orderBy: { priority: "desc" } }); }

  // ===== JURISDICTION =====
  async createJurisdiction(input: { country: string; paymentLicenseRequired?: boolean; kycRequirements?: string; regulatoryStatus?: string; allowedOperations?: string[] }): Promise<string> {
    const existing = await db.jurisdictionProfile.findUnique({ where: { country: input.country } });
    if (existing) return existing.id;
    const jp = await db.jurisdictionProfile.create({ data: { country: input.country, paymentLicenseRequired: input.paymentLicenseRequired ?? false, kycRequirements: input.kycRequirements ?? "STANDARD", regulatoryStatus: input.regulatoryStatus ?? "ACTIVE", allowedOperations: safeJsonStringify(input.allowedOperations ?? ["PAYMENT", "PAYOUT"]) } });
    return jp.id;
  }

  async getJurisdiction(country: string) { return db.jurisdictionProfile.findUnique({ where: { country } }); }
  async listJurisdictions() { return db.jurisdictionProfile.findMany({ orderBy: { country: "asc" } }); }

  // ===== LICENSES =====
  async createLicense(input: { organizationId?: string; country: string; licenseType: string; licenseNumber?: string; issuingAuthority?: string }): Promise<string> {
    const lic = await db.regulatoryLicense.create({ data: { organizationId: input.organizationId ?? null, country: input.country, licenseType: input.licenseType, licenseNumber: input.licenseNumber ?? null, issuingAuthority: input.issuingAuthority ?? null, status: "ACTIVE", issuedAt: new Date() } });
    return lic.id;
  }

  async listLicenses(country?: string) { return db.regulatoryLicense.findMany({ where: country ? { country } : {}, orderBy: { createdAt: "desc" } }); }

  // ===== REPORTS =====
  async generateReport(input: { reportType: string; period: string; jurisdiction?: string; summary?: Record<string, unknown>; data?: Record<string, unknown> }): Promise<string> {
    const report = await db.regulatoryReport.create({ data: { reportType: input.reportType, period: input.period, jurisdiction: input.jurisdiction ?? null, summary: safeJsonStringify(input.summary ?? {}), data: safeJsonStringify(input.data ?? {}) } });
    return report.id;
  }

  async submitReport(reportId: string): Promise<void> {
    await db.regulatoryReport.update({ where: { id: reportId }, data: { status: "SUBMITTED", submittedAt: new Date() } });
  }

  async listReports(filters?: { reportType?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.reportType) where.reportType = filters.reportType;
    if (filters?.status) where.status = filters.status;
    return db.regulatoryReport.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  // ===== RESERVE ATTESTATION =====
  async createAttestation(input: { currency: string; totalReserves: string; availableLiquidity: string; lockedCollateral: string; insuranceCoverage: string; settlementExposure: string; riskScore?: number }): Promise<string> {
    const att = await db.reserveAttestation.create({ data: { currency: input.currency, totalReserves: input.totalReserves, availableLiquidity: input.availableLiquidity, lockedCollateral: input.lockedCollateral, insuranceCoverage: input.insuranceCoverage, settlementExposure: input.settlementExposure, riskScore: input.riskScore ?? 0, proofHash: `attest_${Date.now()}` } });
    return att.id;
  }

  async listAttestations(currency?: string) { return db.reserveAttestation.findMany({ where: currency ? { currency } : {}, orderBy: { attestedAt: "desc" }, take: 50 }); }

  // ===== AML ALERTS =====
  async listAMLAlerts(filters?: { status?: string; riskLevel?: string; alertType?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.riskLevel) where.riskLevel = filters.riskLevel;
    if (filters?.alertType) where.alertType = filters.alertType;
    return db.aMLAlert.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  async resolveAMLAlert(alertId: string, resolution: string, resolvedBy: string): Promise<void> {
    await db.aMLAlert.update({ where: { id: alertId }, data: { status: "RESOLVED", resolution, resolvedBy, resolvedAt: new Date() } });
  }

  // ===== INVESTIGATIONS =====
  async createInvestigation(input: { caseType: string; title: string; description?: string; amlAlertId?: string; entityId?: string; entityType?: string; priority?: string }): Promise<string> {
    const inv = await db.investigationCase.create({ data: { caseType: input.caseType, title: input.title, description: input.description ?? "", amlAlertId: input.amlAlertId ?? null, entityId: input.entityId ?? null, entityType: input.entityType ?? null, priority: input.priority ?? "MEDIUM" } });
    return inv.id;
  }

  async resolveInvestigation(caseId: string, resolution: string, notes: string): Promise<void> {
    await db.investigationCase.update({ where: { id: caseId }, data: { status: "RESOLVED", resolution, resolutionNotes: notes, resolvedAt: new Date() } });
  }

  async listInvestigations(filters?: { status?: string; caseType?: string; priority?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    if (filters?.caseType) where.caseType = filters.caseType;
    if (filters?.priority) where.priority = filters.priority;
    return db.investigationCase.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  // ===== AUDIT =====
  async listAudit(filters?: { entityType?: string; action?: string; decision?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.entityType) where.entityType = filters.entityType;
    if (filters?.action) where.action = filters.action;
    if (filters?.decision) where.decision = filters.decision;
    return db.complianceAudit.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  // ===== STATS =====
  async getStats() {
    const identities = await db.identityProfile.count();
    const verified = await db.identityProfile.count({ where: { verificationLevel: { not: "UNVERIFIED" } } });
    const pendingVerifications = await db.verificationRequest.count({ where: { status: "PENDING" } });
    const kycChecks = await db.kYCCheck.count();
    const kybChecks = await db.kYBCheck.count();
    const sanctionsChecks = await db.sanctionsCheck.count();
    const pepChecks = await db.pEPCheck.count();
    const amlAlerts = await db.aMLAlert.count({ where: { status: "OPEN" } });
    const investigations = await db.investigationCase.count({ where: { status: "OPEN" } });
    const rules = await db.complianceRule.count({ where: { isActive: true } });
    const jurisdictions = await db.jurisdictionProfile.count();
    const licenses = await db.regulatoryLicense.count({ where: { status: "ACTIVE" } });
    const reports = await db.regulatoryReport.count();
    const attestations = await db.reserveAttestation.count();
    const complianceDecisions = await db.complianceDecision.count();
    const blockedTransactions = await db.complianceDecision.count({ where: { decision: "BLOCKED" } });
    return { identities, verified, pendingVerifications, kycChecks, kybChecks, sanctionsChecks, pepChecks, amlAlerts, investigations, rules, jurisdictions, licenses, reports, attestations, complianceDecisions, blockedTransactions };
  }
}

export const complianceService = new ComplianceService();
export { COMPLIANCE_EVENTS };
