/**
 * LiquidityProviderService — full provider lifecycle & capabilities management.
 *
 * Lifecycle: PENDING → KYB → VERIFIED → ACTIVE → SUSPENDED → OFFBOARDED
 * Integrates with: EventBus, AuditService, ReserveOrchestration
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import {
  LiquidityProviderStatus,
  type LiquidityProviderProfile,
  type ProviderCapabilities,
  type ProviderFees,
  type ProviderPerformanceMetrics,
} from "../../packages/shared/m2";
import { getEventBus, PaySwapEvents } from "../events/event-bus";
import { auditService } from "../audit/audit-service";

export interface CreateLiquidityProviderInput {
  name: string;
  code: string;
  capabilities?: Partial<ProviderCapabilities>;
  fees?: Partial<ProviderFees>;
  spreads?: Record<string, number>;
  maxExposure?: string;
  collateralRatio?: string;
}

export interface ProviderDashboard {
  provider: LiquidityProviderProfile;
  health: {
    status: LiquidityProviderStatus;
    reputationScore: number;
    performanceMetrics: ProviderPerformanceMetrics;
    riskLevel: string;
  };
  settlementStats: {
    totalSettlements: number;
    successRate: number;
    totalVolume: string;
    avgSettlementTimeMins: number;
  };
  reserves: {
    totalAvailable: string;
    totalLocked: string;
    byCurrency: Record<string, { available: string; locked: string }>;
  };
}

const M2_EVENTS = {
  ...PaySwapEvents,
  LP_CREATED: "liquidity_provider.created",
  LP_STATUS_CHANGED: "liquidity_provider.status_changed",
  LP_VERIFIED: "liquidity_provider.verified",
  LP_SUSPENDED: "liquidity_provider.suspended",
} as const;

function toProfile(row: {
  id: string; name: string; code: string; status: string;
  capabilities: string; fees: string; spreads: string;
  maxExposure: string; collateralRatio: string; reputationScore: number;
  performanceMetrics: string; verifiedBacking: string;
}): LiquidityProviderProfile {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    status: row.status as LiquidityProviderStatus,
    capabilities: parseJsonField(row.capabilities, { countries: [], currencies: [], payoutMethods: [], pspConnections: [], bankingPartners: [], operatingHours: { days: [], start: "", end: "", timezone: "" } }),
    fees: parseJsonField(row.fees, { percentageBps: 0, fixedFee: "0" }),
    spreads: parseJsonField(row.spreads, {}),
    maxExposure: row.maxExposure,
    collateralRatio: row.collateralRatio,
    reputationScore: row.reputationScore,
    performanceMetrics: parseJsonField(row.performanceMetrics, { latencyMs: 0, successRate: 0, uptime: 0, avgSettlementTimeMins: 0 }),
    verifiedBacking: parseJsonField(row.verifiedBacking, {}),
  };
}

export class LiquidityProviderService {
  async create(input: CreateLiquidityProviderInput, actorId?: string): Promise<LiquidityProviderProfile> {
    const row = await db.liquidityProvider.create({
      data: {
        name: input.name,
        code: input.code,
        status: LiquidityProviderStatus.PENDING,
        capabilities: safeJsonStringify(input.capabilities ?? {}),
        fees: safeJsonStringify(input.fees ?? { percentageBps: 0, fixedFee: "0" }),
        spreads: safeJsonStringify(input.spreads ?? {}),
        maxExposure: input.maxExposure ?? "0",
        collateralRatio: input.collateralRatio ?? "0",
      },
    });

    const profile = toProfile(row);
    const bus = getEventBus();
    await bus.publish(M2_EVENTS.LP_CREATED, profile, { providerId: row.id });

    await auditService.log({
      actorId,
      action: "liquidity_provider.created",
      resource: "liquidity_provider",
      metadata: { providerId: row.id, name: row.name, code: row.code },
    });

    return profile;
  }

  async getById(id: string): Promise<LiquidityProviderProfile | null> {
    const row = await db.liquidityProvider.findUnique({ where: { id } });
    return row ? toProfile(row) : null;
  }

  async getByCode(code: string): Promise<LiquidityProviderProfile | null> {
    const row = await db.liquidityProvider.findUnique({ where: { code } });
    return row ? toProfile(row) : null;
  }

  async list(filters?: { status?: LiquidityProviderStatus; limit?: number }): Promise<LiquidityProviderProfile[]> {
    const where: Record<string, unknown> = {};
    if (filters?.status) where.status = filters.status;
    const rows = await db.liquidityProvider.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: Math.min(filters?.limit ?? 50, 200),
    });
    return rows.map(toProfile);
  }

  async transition(id: string, newStatus: LiquidityProviderStatus, actorId?: string): Promise<LiquidityProviderProfile> {
    const row = await db.liquidityProvider.findUnique({ where: { id } });
    if (!row) throw new Error(`Liquidity provider not found: ${id}`);

    const updated = await db.liquidityProvider.update({
      where: { id },
      data: { status: newStatus },
    });

    const profile = toProfile(updated);
    const bus = getEventBus();
    await bus.publish(M2_EVENTS.LP_STATUS_CHANGED, profile, { providerId: id, from: row.status, to: newStatus });

    const eventMap: Partial<Record<LiquidityProviderStatus, string>> = {
      [LiquidityProviderStatus.VERIFIED]: M2_EVENTS.LP_VERIFIED,
      [LiquidityProviderStatus.SUSPENDED]: M2_EVENTS.LP_SUSPENDED,
    };
    if (eventMap[newStatus]) {
      await bus.publish(eventMap[newStatus]!, profile, { providerId: id });
    }

    await auditService.log({
      actorId,
      action: "liquidity_provider.status_changed",
      resource: "liquidity_provider",
      metadata: { providerId: id, from: row.status, to: newStatus },
    });

    return profile;
  }

  async updateMetrics(id: string, metrics: Partial<ProviderPerformanceMetrics>): Promise<LiquidityProviderProfile> {
    const row = await db.liquidityProvider.findUnique({ where: { id } });
    if (!row) throw new Error(`Liquidity provider not found: ${id}`);
    const existing = parseJsonField(row.performanceMetrics, { latencyMs: 0, successRate: 0, uptime: 0, avgSettlementTimeMins: 0 });
    const merged = { ...existing, ...metrics };
    const updated = await db.liquidityProvider.update({
      where: { id },
      data: { performanceMetrics: safeJsonStringify(merged) },
    });
    return toProfile(updated);
  }

  async getDashboard(id: string): Promise<ProviderDashboard | null> {
    const provider = await this.getById(id);
    if (!provider) return null;

    const reserves = await db.reserve.findMany({ where: { liquidityProviderId: id } });
    const byCurrency: Record<string, { available: string; locked: string }> = {};
    let totalAvailable = 0;
    let totalLocked = 0;
    for (const r of reserves) {
      const avail = Number(r.availableBalance);
      const locked = Number(r.lockedBalance);
      totalAvailable += avail;
      totalLocked += locked;
      byCurrency[r.currency] = { available: r.availableBalance, locked: r.lockedBalance };
    }

    const verifications = await db.liquidityVerification.findMany({ where: { liquidityProviderId: id } });
    const successCount = verifications.filter((v) => v.status === "VERIFIED").length;

    return {
      provider,
      health: {
        status: provider.status,
        reputationScore: provider.reputationScore,
        performanceMetrics: provider.performanceMetrics,
        riskLevel: reserves[0]?.riskLevel ?? "LOW",
      },
      settlementStats: {
        totalSettlements: verifications.filter((v) => v.verificationType === "SETTLEMENT").length,
        successRate: verifications.length > 0 ? successCount / verifications.length : 0,
        totalVolume: String(totalAvailable),
        avgSettlementTimeMins: provider.performanceMetrics.avgSettlementTimeMins,
      },
      reserves: {
        totalAvailable: String(totalAvailable),
        totalLocked: String(totalLocked),
        byCurrency,
      },
    };
  }

  async getHealth(id: string) {
    const provider = await this.getById(id);
    if (!provider) return null;
    return {
      providerId: id,
      status: provider.status,
      reputationScore: provider.reputationScore,
      performanceMetrics: provider.performanceMetrics,
      isHealthy: provider.status === LiquidityProviderStatus.ACTIVE && provider.performanceMetrics.uptime > 0.95,
    };
  }

  async getSettlementStats(id: string) {
    const dashboard = await this.getDashboard(id);
    return dashboard?.settlementStats ?? null;
  }
}

export const liquidityProviderService = new LiquidityProviderService();
export { M2_EVENTS };
