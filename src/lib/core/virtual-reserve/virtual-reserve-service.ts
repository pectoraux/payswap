/**
 * VirtualReserveNetworkService
 *
 * The financial brain of PaySwap. Aggregates all liquidity sources into one
 * unified reserve orchestration layer:
 *   - PaySwap-owned reserves
 *   - Merchant-contributed liquidity
 *   - Community liquidity providers
 *   - Partner PSP accounts
 *   - Stablecoin liquidity
 *   - Future blockchain settlement liquidity
 *
 * Responsibilities: aggregate, calculate capacity/exposure, enforce collateral
 * limits, rank routes, reserve/release liquidity, maintain health.
 */

import { db } from "../../db";
import { parseJsonField, safeJsonStringify } from "../../packages/shared";
import {
  ReserveSourceType,
  ReservationStatus,
  RoutePreference,
  type VirtualReserveInfo,
  type LiquidityReservationInfo,
  type RouteScoreBreakdown,
  type ScoredRoute,
  type NetworkHealth,
} from "../../packages/shared/m3";
import { collateralManagementService } from "../collateral/collateral-service";
import { getEventBus } from "../events/event-bus";
import { auditService } from "../audit/audit-service";

const M3_EVENTS = {
  RESERVE_CREATED: "virtual_reserve.created",
  RESERVE_LOCKED: "virtual_reserve.locked",
  RESERVE_RELEASED: "virtual_reserve.released",
  RESERVATION_EXPIRED: "virtual_reserve.reservation_expired",
  RESERVATION_FAILED: "virtual_reserve.reservation_failed",
  NETWORK_HEALTH_CHANGED: "virtual_reserve.network_health_changed",
} as const;

function toInfo(row: {
  id: string; sourceType: string; liquidityProviderId: string | null; merchantId: string | null;
  organizationId: string | null; currency: string; availableBalance: string; lockedBalance: string;
  totalCapacity: string; exposure: string; maxExposure: string; collateralRatio: number;
  reputationScore: number; riskScore: number; complianceScore: number; isActive: boolean;
  lastVerifiedAt: Date | null;
}): VirtualReserveInfo {
  return {
    id: row.id,
    sourceType: row.sourceType as ReserveSourceType,
    liquidityProviderId: row.liquidityProviderId,
    merchantId: row.merchantId,
    organizationId: row.organizationId,
    currency: row.currency,
    availableBalance: row.availableBalance,
    lockedBalance: row.lockedBalance,
    totalCapacity: row.totalCapacity,
    exposure: row.exposure,
    maxExposure: row.maxExposure,
    collateralRatio: row.collateralRatio,
    reputationScore: row.reputationScore,
    riskScore: row.riskScore,
    complianceScore: row.complianceScore,
    isActive: row.isActive,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
  };
}

function toReservationInfo(row: {
  id: string; intentId: string | null; virtualReserveId: string; amount: string; currency: string;
  status: string; expiresAt: Date; lockedAt: Date | null; usedAt: Date | null; releasedAt: Date | null;
  failedAt: Date | null; failureReason: string | null; createdAt: Date;
}): LiquidityReservationInfo {
  return {
    id: row.id,
    intentId: row.intentId,
    virtualReserveId: row.virtualReserveId,
    amount: row.amount,
    currency: row.currency,
    status: row.status as ReservationStatus,
    expiresAt: row.expiresAt.toISOString(),
    lockedAt: row.lockedAt ? row.lockedAt.toISOString() : null,
    usedAt: row.usedAt ? row.usedAt.toISOString() : null,
    releasedAt: row.releasedAt ? row.releasedAt.toISOString() : null,
    failedAt: row.failedAt ? row.failedAt.toISOString() : null,
    failureReason: row.failureReason,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface CreateVirtualReserveInput {
  sourceType: ReserveSourceType;
  liquidityProviderId?: string;
  merchantId?: string;
  organizationId?: string;
  currency: string;
  availableBalance?: string;
  totalCapacity?: string;
  reputationScore?: number;
  riskScore?: number;
  complianceScore?: number;
}

export class VirtualReserveNetworkService {
  /**
   * Register a new virtual reserve in the network.
   */
  async create(input: CreateVirtualReserveInput): Promise<VirtualReserveInfo> {
    // Compute collateral-imposed max exposure
    const collateralRatio = input.sourceType === ReserveSourceType.PAYSWAP_OWNED ? 1.0 : 0.9;
    const available = input.availableBalance ?? "0";
    const maxExposure = String(Math.floor(Number(available) * collateralRatio));

    const row = await db.virtualReserve.create({
      data: {
        sourceType: input.sourceType,
        liquidityProviderId: input.liquidityProviderId ?? null,
        merchantId: input.merchantId ?? null,
        organizationId: input.organizationId ?? null,
        currency: input.currency,
        availableBalance: available,
        totalCapacity: input.totalCapacity ?? available,
        maxExposure,
        collateralRatio,
        reputationScore: input.reputationScore ?? 0,
        riskScore: input.riskScore ?? 0,
        complianceScore: input.complianceScore ?? 0,
        lastVerifiedAt: new Date(),
      },
    });

    const info = toInfo(row);
    const bus = getEventBus();
    await bus.publish(M3_EVENTS.RESERVE_CREATED, info, { reserveId: row.id });
    await auditService.log({ action: "virtual_reserve.created", resource: "virtual_reserve", metadata: { reserveId: row.id, sourceType: input.sourceType, currency: input.currency } });
    return info;
  }

  async getById(id: string): Promise<VirtualReserveInfo | null> {
    const row = await db.virtualReserve.findUnique({ where: { id } });
    return row ? toInfo(row) : null;
  }

  async list(filters?: { currency?: string; sourceType?: ReserveSourceType; activeOnly?: boolean }): Promise<VirtualReserveInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.currency) where.currency = filters.currency;
    if (filters?.sourceType) where.sourceType = filters.sourceType;
    if (filters?.activeOnly ?? true) where.isActive = true;
    const rows = await db.virtualReserve.findMany({ where, orderBy: { availableBalance: "desc" } });
    return rows.map(toInfo);
  }

  /**
   * Aggregate total available capacity across all sources for a currency.
   */
  async getAggregateCapacity(currency: string): Promise<{
    totalAvailable: number;
    totalLocked: number;
    totalExposure: number;
    totalCapacity: number;
    bySource: Record<string, { available: number; locked: number; count: number }>;
  }> {
    const reserves = await this.list({ currency, activeOnly: true });
    let totalAvailable = 0;
    let totalLocked = 0;
    let totalExposure = 0;
    let totalCapacity = 0;
    const bySource: Record<string, { available: number; locked: number; count: number }> = {};

    for (const r of reserves) {
      const avail = Number(r.availableBalance);
      const locked = Number(r.lockedBalance);
      const exposure = Number(r.exposure);
      const cap = Number(r.totalCapacity);
      totalAvailable += avail;
      totalLocked += locked;
      totalExposure += exposure;
      totalCapacity += cap;
      if (!bySource[r.sourceType]) bySource[r.sourceType] = { available: 0, locked: 0, count: 0 };
      bySource[r.sourceType].available += avail;
      bySource[r.sourceType].locked += locked;
      bySource[r.sourceType].count++;
    }

    return { totalAvailable, totalLocked, totalExposure, totalCapacity, bySource };
  }

  /**
   * Multi-objective route scoring. 7 factors:
   * liquidity availability, provider reputation, settlement speed, cost,
   * risk score, FX efficiency, compliance score.
   */
  scoreReserve(reserve: VirtualReserveInfo, amount: number, fxRate: number, preference: RoutePreference): RouteScoreBreakdown {
    // 1. Liquidity availability (0-100): does it have enough?
    const liquidityAvailability = Math.min(100, (Number(reserve.availableBalance) / Math.max(amount, 1)) * 50 + 50);
    // 2. Provider reputation (0-100)
    const providerReputation = reserve.reputationScore;
    // 3. Settlement speed (0-100): inverse of risk score proxy + collateral health
    const settlementSpeed = Math.max(0, 100 - reserve.riskScore * 0.5);
    // 4. Cost (0-100): stablecoin/merchant = cheapest, partner_psp = priciest
    const costMap: Record<ReserveSourceType, number> = {
      [ReserveSourceType.MERCHANT_CONTRIBUTED]: 95,
      [ReserveSourceType.STABLECOIN]: 90,
      [ReserveSourceType.PAYSWAP_OWNED]: 80,
      [ReserveSourceType.COMMUNITY_PROVIDER]: 70,
      [ReserveSourceType.PARTNER_PSP]: 50,
      [ReserveSourceType.FUTURE_BLOCKCHAIN]: 60,
    };
    const cost = costMap[reserve.sourceType] ?? 50;
    // 5. Risk (0-100, higher = safer): inverse of riskScore
    const risk = Math.max(0, 100 - reserve.riskScore);
    // 6. FX efficiency (0-100): closer to mid-market = better
    const fxefficiency = Math.max(0, 100 - Math.abs(fxRate - 1) * 1000);
    // 7. Compliance (0-100)
    const compliance = reserve.complianceScore;

    // Weights based on preference
    const weights = this.getWeights(preference);
    const total =
      liquidityAvailability * weights.liquidity +
      providerReputation * weights.reputation +
      settlementSpeed * weights.speed +
      cost * weights.cost +
      risk * weights.risk +
      fxefficiency * weights.fx +
      compliance * weights.compliance;

    return {
      liquidityAvailability: Math.round(liquidityAvailability),
      providerReputation: Math.round(providerReputation),
      settlementSpeed: Math.round(settlementSpeed),
      cost: Math.round(cost),
      risk: Math.round(risk),
      fxefficiency: Math.round(fxefficiency),
      compliance: Math.round(compliance),
      total: Math.round(total),
    };
  }

  private getWeights(preference: RoutePreference) {
    const base = { liquidity: 0.15, reputation: 0.15, speed: 0.15, cost: 0.15, risk: 0.15, fx: 0.1, compliance: 0.15 };
    switch (preference) {
      case RoutePreference.CHEAPEST: return { ...base, cost: 0.35, liquidity: 0.1, risk: 0.1 };
      case RoutePreference.FASTEST: return { ...base, speed: 0.35, liquidity: 0.1 };
      case RoutePreference.MOST_RELIABLE: return { ...base, reputation: 0.3, compliance: 0.2 };
      case RoutePreference.LOWEST_RISK: return { ...base, risk: 0.35, compliance: 0.2, liquidity: 0.1 };
      default: return base;
    }
  }

  /**
   * Rank settlement routes by multi-objective score.
   */
  async rankRoutes(input: {
    currency: string;
    amount: string;
    fxRate?: number;
    preference?: RoutePreference;
  }): Promise<{ scored: ScoredRoute[]; explanation: string }> {
    const reserves = await this.list({ currency: input.currency, activeOnly: true });
    const amount = Number(input.amount);
    const fxRate = input.fxRate ?? 1;
    const preference = input.preference ?? RoutePreference.BALANCED;

    // Filter: must have available balance AND not exceed max exposure
    const viable = reserves.filter((r) => {
      const avail = Number(r.availableBalance);
      const exposure = Number(r.exposure);
      const maxExp = Number(r.maxExposure);
      return avail >= amount && exposure + amount <= maxExp;
    });

    const scored: ScoredRoute[] = viable.map((r) => {
      const breakdown = this.scoreReserve(r, amount, fxRate, preference);
      return {
        virtualReserveId: r.id,
        sourceType: r.sourceType,
        currency: r.currency,
        availableBalance: r.availableBalance,
        score: breakdown.total,
        breakdown,
      };
    }).sort((a, b) => b.score - a.score);

    const explanation = scored.length === 0
      ? `No viable reserves for ${input.amount} ${input.currency}. Checked ${reserves.length} reserves.`
      : `Ranked ${scored.length} viable reserves for ${input.amount} ${input.currency} (preference: ${preference}). Best: ${scored[0].sourceType} at ${scored[0].score}/100.`;

    return { scored, explanation };
  }

  /**
   * Reserve liquidity before executing a transaction.
   * Lifecycle: CREATED → LOCKED → USED → RELEASED (or EXPIRED/FAILED)
   */
  async reserveLiquidity(input: {
    virtualReserveId: string;
    amount: string;
    currency: string;
    intentId?: string;
    ttlMinutes?: number;
  }): Promise<LiquidityReservationInfo> {
    const reserve = await db.virtualReserve.findUnique({ where: { id: input.virtualReserveId } });
    if (!reserve) throw new Error("Virtual reserve not found");
    if (!reserve.isActive) throw new Error("Reserve is not active");

    const amount = Number(input.amount);
    const available = Number(reserve.availableBalance);
    const exposure = Number(reserve.exposure);
    const maxExp = Number(reserve.maxExposure);

    // Enforce collateral limits
    if (available < amount) throw new Error(`Insufficient available balance: ${available} < ${amount}`);
    if (exposure + amount > maxExp) throw new Error(`Collateral limit exceeded: exposure ${exposure + amount} > max ${maxExp}`);

    const expiresAt = new Date(Date.now() + (input.ttlMinutes ?? 5) * 60_000);

    // Create reservation
    const reservation = await db.liquidityReservation.create({
      data: {
        intentId: input.intentId ?? null,
        virtualReserveId: input.virtualReserveId,
        amount: input.amount,
        currency: input.currency,
        status: ReservationStatus.CREATED,
        expiresAt,
      },
    });

    // Lock the balance immediately
    const updatedReserve = await db.virtualReserve.update({
      where: { id: input.virtualReserveId },
      data: {
        availableBalance: String(available - amount),
        lockedBalance: String(Number(reserve.lockedBalance) + amount),
        exposure: String(exposure + amount),
      },
    });

    const lockedReservation = await db.liquidityReservation.update({
      where: { id: reservation.id },
      data: { status: ReservationStatus.LOCKED, lockedAt: new Date() },
    });

    const bus = getEventBus();
    await bus.publish(M3_EVENTS.RESERVE_LOCKED, { reservationId: reservation.id, reserveId: input.virtualReserveId, amount: input.amount }, { reservationId: reservation.id });
    await auditService.log({ action: "virtual_reserve.locked", resource: "virtual_reserve", metadata: { reservationId: reservation.id, reserveId: input.virtualReserveId, amount: input.amount } });

    return toReservationInfo(lockedReservation);
  }

  /**
   * Mark a reservation as used (settlement executed).
   */
  async useReservation(reservationId: string): Promise<LiquidityReservationInfo> {
    const reservation = await db.liquidityReservation.findUnique({ where: { id: reservationId } });
    if (!reservation) throw new Error("Reservation not found");
    if (reservation.status !== ReservationStatus.LOCKED) throw new Error(`Reservation not LOCKED (current: ${reservation.status})`);
    if (reservation.expiresAt < new Date()) {
      return this.expireReservation(reservationId);
    }

    const reserve = await db.virtualReserve.findUnique({ where: { id: reservation.virtualReserveId } });
    if (!reserve) throw new Error("Reserve not found");

    // Move from locked to consumed: reduce lockedBalance + totalCapacity
    const updated = await db.liquidityReservation.update({
      where: { id: reservationId },
      data: { status: ReservationStatus.USED, usedAt: new Date() },
    });

    await db.virtualReserve.update({
      where: { id: reservation.virtualReserveId },
      data: {
        lockedBalance: String(Math.max(0, Number(reserve.lockedBalance) - Number(reservation.amount))),
        totalCapacity: String(Math.max(0, Number(reserve.totalCapacity) - Number(reservation.amount))),
        // exposure stays until settlement confirms; released on release()
      },
    });

    return toReservationInfo(updated);
  }

  /**
   * Release a reservation after settlement completes (success or failure).
   */
  async releaseReservation(reservationId: string, reason?: string): Promise<LiquidityReservationInfo> {
    const reservation = await db.liquidityReservation.findUnique({ where: { id: reservationId } });
    if (!reservation) throw new Error("Reservation not found");
    if (reservation.status === ReservationStatus.RELEASED || reservation.status === ReservationStatus.EXPIRED) {
      return toReservationInfo(reservation);
    }

    const reserve = await db.virtualReserve.findUnique({ where: { id: reservation.virtualReserveId } });
    if (!reserve) throw new Error("Reserve not found");

    const amount = Number(reservation.amount);

    // If it was LOCKED (not USED), return the balance to available
    const wasLocked = reservation.status === ReservationStatus.LOCKED;
    const data: Record<string, unknown> = {
      status: ReservationStatus.RELEASED,
      releasedAt: new Date(),
    };
    if (reason) data.failureReason = reason;

    const updated = await db.liquidityReservation.update({ where: { id: reservationId }, data });

    // Update reserve: reduce locked/exposure, restore available if not used
    const reserveUpdate: Record<string, unknown> = {
      exposure: String(Math.max(0, Number(reserve.exposure) - amount)),
    };
    if (wasLocked) {
      reserveUpdate.lockedBalance = String(Math.max(0, Number(reserve.lockedBalance) - amount));
      reserveUpdate.availableBalance = String(Number(reserve.availableBalance) + amount);
    } else {
      // Was USED — locked already reduced in useReservation()
      reserveUpdate.lockedBalance = String(Math.max(0, Number(reserve.lockedBalance) - amount));
    }
    await db.virtualReserve.update({ where: { id: reservation.virtualReserveId }, data: reserveUpdate });

    const bus = getEventBus();
    await bus.publish(M3_EVENTS.RESERVE_RELEASED, { reservationId, reason }, { reservationId });
    await auditService.log({ action: "virtual_reserve.released", resource: "virtual_reserve", metadata: { reservationId, reason } });

    return toReservationInfo(updated);
  }

  /**
   * Fail a reservation (settlement failed).
   */
  async failReservation(reservationId: string, reason: string): Promise<LiquidityReservationInfo> {
    const updated = await db.liquidityReservation.update({
      where: { id: reservationId },
      data: { status: ReservationStatus.FAILED, failedAt: new Date(), failureReason: reason },
    });

    // Release the locked balance back
    const reserve = await db.virtualReserve.findUnique({ where: { id: updated.virtualReserveId } });
    if (reserve) {
      const amount = Number(updated.amount);
      await db.virtualReserve.update({
        where: { id: updated.virtualReserveId },
        data: {
          availableBalance: String(Number(reserve.availableBalance) + amount),
          lockedBalance: String(Math.max(0, Number(reserve.lockedBalance) - amount)),
          exposure: String(Math.max(0, Number(reserve.exposure) - amount)),
        },
      });
    }

    const bus = getEventBus();
    await bus.publish(M3_EVENTS.RESERVATION_FAILED, { reservationId, reason }, { reservationId });
    await auditService.log({ action: "virtual_reserve.failed", resource: "virtual_reserve", metadata: { reservationId, reason } });

    return toReservationInfo(updated);
  }

  /**
   * Expire a reservation that exceeded its TTL.
   */
  async expireReservation(reservationId: string): Promise<LiquidityReservationInfo> {
    const updated = await db.liquidityReservation.update({
      where: { id: reservationId },
      data: { status: ReservationStatus.EXPIRED, failedAt: new Date(), failureReason: "TTL expired" },
    });

    const reserve = await db.virtualReserve.findUnique({ where: { id: updated.virtualReserveId } });
    if (reserve) {
      const amount = Number(updated.amount);
      await db.virtualReserve.update({
        where: { id: updated.virtualReserveId },
        data: {
          availableBalance: String(Number(reserve.availableBalance) + amount),
          lockedBalance: String(Math.max(0, Number(reserve.lockedBalance) - amount)),
          exposure: String(Math.max(0, Number(reserve.exposure) - amount)),
        },
      });
    }

    const bus = getEventBus();
    await bus.publish(M3_EVENTS.RESERVATION_EXPIRED, { reservationId }, { reservationId });
    return toReservationInfo(updated);
  }

  /**
   * Sweep expired reservations (call periodically).
   */
  async sweepExpired(): Promise<number> {
    const expired = await db.liquidityReservation.findMany({
      where: { status: ReservationStatus.LOCKED, expiresAt: { lt: new Date() } },
    });
    for (const r of expired) {
      await this.expireReservation(r.id);
    }
    return expired.length;
  }

  async getReservation(id: string): Promise<LiquidityReservationInfo | null> {
    const row = await db.liquidityReservation.findUnique({ where: { id } });
    return row ? toReservationInfo(row) : null;
  }

  async listReservations(filters?: { virtualReserveId?: string; status?: ReservationStatus }): Promise<LiquidityReservationInfo[]> {
    const where: Record<string, unknown> = {};
    if (filters?.virtualReserveId) where.virtualReserveId = filters.virtualReserveId;
    if (filters?.status) where.status = filters.status;
    const rows = await db.liquidityReservation.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(toReservationInfo);
  }

  /**
   * Network health overview.
   */
  async getHealth(): Promise<NetworkHealth> {
    const reserves = await this.list({ activeOnly: true });
    let totalCapacity = 0;
    let totalAvailable = 0;
    let totalLocked = 0;
    let totalExposure = 0;
    const currencies = new Set<string>();

    for (const r of reserves) {
      totalCapacity += Number(r.totalCapacity);
      totalAvailable += Number(r.availableBalance);
      totalLocked += Number(r.lockedBalance);
      totalExposure += Number(r.exposure);
      currencies.add(r.currency);
    }

    const activeProviders = await db.liquidityProvider.count({ where: { status: "ACTIVE" } });
    const merchantContributions = await db.reserveContribution.count({ where: { status: "ACTIVE" } });

    // Count failed routes in last 24h
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const failedRoutes24h = await db.routeDecision.count({
      where: { createdAt: { gte: since } },
    });

    const utilizationRate = totalCapacity > 0 ? totalLocked / totalCapacity : 0;
    const status: NetworkHealth["status"] = utilizationRate > 0.8 ? "CRITICAL" : utilizationRate > 0.5 ? "DEGRADED" : "HEALTHY";

    return {
      totalCapacity: String(totalCapacity),
      totalAvailable: String(totalAvailable),
      totalLocked: String(totalLocked),
      totalExposure: String(totalExposure),
      activeReserves: reserves.length,
      activeProviders,
      merchantContributions,
      countriesUnlocked: Array.from(currencies),
      failedRoutes24h,
      utilizationRate,
      status,
    };
  }
}

export const virtualReserveNetworkService = new VirtualReserveNetworkService();
export { M3_EVENTS };
