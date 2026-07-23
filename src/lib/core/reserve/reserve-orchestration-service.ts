/**
 * Reserve Orchestration Engine
 *
 * Manages multiple reserve sources (PaySwap, LP, Application, Stablecoin, Partner PSP).
 * Routing engine selects optimal reserve based on:
 * lowest risk, highest liquidity, lowest cost, lowest latency, highest reputation.
 */

import { db } from "../../db";
import { parseJsonField, safeJsonStringify } from "../../packages/shared";
import { ReserveSource, RiskLevel, type ReserveInfo } from "../../packages/shared/m2";
import { getEventBus } from "../events/event-bus";
import { auditService } from "../audit/audit-service";

export interface ReserveSelectionCriteria {
  currency: string;
  amount: string;
  prioritize?: "RISK" | "LIQUIDITY" | "COST" | "LATENCY" | "REPUTATION";
}

export interface ReserveSelection {
  selected: ReserveInfo | null;
  alternatives: ReserveInfo[];
  explanation: string;
  scoring: Array<{ reserveId: string; source: string; score: number; breakdown: Record<string, number> }>;
}

function toInfo(row: {
  id: string; source: string; liquidityProviderId: string | null; currency: string;
  availableBalance: string; lockedBalance: string; totalBalance: string;
  riskLevel: string; latencyMs: number; reputationScore: number; costBps: number;
  isActive: boolean; lastVerifiedAt: Date | null;
}): ReserveInfo {
  return {
    id: row.id,
    source: row.source as ReserveSource,
    liquidityProviderId: row.liquidityProviderId,
    currency: row.currency,
    availableBalance: row.availableBalance,
    lockedBalance: row.lockedBalance,
    totalBalance: row.totalBalance,
    riskLevel: row.riskLevel as RiskLevel,
    latencyMs: row.latencyMs,
    reputationScore: row.reputationScore,
    costBps: row.costBps,
    isActive: row.isActive,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
  };
}

export class ReserveOrchestrationService {
  async create(input: {
    source: ReserveSource;
    liquidityProviderId?: string;
    currency: string;
    availableBalance?: string;
    riskLevel?: RiskLevel;
    latencyMs?: number;
    reputationScore?: number;
    costBps?: number;
  }): Promise<ReserveInfo> {
    const available = input.availableBalance ?? "0";
    const row = await db.reserve.create({
      data: {
        source: input.source,
        liquidityProviderId: input.liquidityProviderId ?? null,
        currency: input.currency,
        availableBalance: available,
        totalBalance: available,
        riskLevel: input.riskLevel ?? RiskLevel.LOW,
        latencyMs: input.latencyMs ?? 0,
        reputationScore: input.reputationScore ?? 0,
        costBps: input.costBps ?? 0,
        lastVerifiedAt: new Date(),
      },
    });
    return toInfo(row);
  }

  async list(filters?: { currency?: string; source?: ReserveSource }): Promise<ReserveInfo[]> {
    const where: Record<string, unknown> = { isActive: true };
    if (filters?.currency) where.currency = filters.currency;
    if (filters?.source) where.source = filters.source;
    const rows = await db.reserve.findMany({ where, orderBy: { reputationScore: "desc" } });
    return rows.map(toInfo);
  }

  async getByCurrency(currency: string): Promise<ReserveInfo[]> {
    return this.list({ currency });
  }

  /**
   * Core routing engine — selects the best reserve for a given request.
   * Scores each candidate on 5 dimensions, then picks the highest scorer.
   */
  async selectReserve(criteria: ReserveSelectionCriteria): Promise<ReserveSelection> {
    const candidates = await this.getByCurrency(criteria.currency);
    const amount = Number(criteria.amount);

    // Filter: must have sufficient available balance
    const viable = candidates.filter((r) => Number(r.availableBalance) >= amount && r.isActive);

    if (viable.length === 0) {
      return {
        selected: null,
        alternatives: [],
        explanation: `No reserve has sufficient available balance for ${criteria.amount} ${criteria.currency}. Total candidates checked: ${candidates.length}.`,
        scoring: candidates.map((r) => ({
          reserveId: r.id,
          source: r.source,
          score: 0,
          breakdown: { available: Number(r.availableBalance) },
        })),
      };
    }

    // Score each candidate: 0-100 per dimension
    const scoring = viable.map((r) => {
      const riskScore = r.riskLevel === RiskLevel.LOW ? 100 : r.riskLevel === RiskLevel.MEDIUM ? 60 : 20;
      const liquidityScore = Math.min(100, (Number(r.availableBalance) / Math.max(amount, 1)) * 50);
      const costScore = Math.max(0, 100 - r.costBps);
      const latencyScore = Math.max(0, 100 - Math.min(100, r.latencyMs / 10));
      const reputationScore = r.reputationScore;

      const weights = this.getWeights(criteria.prioritize);
      const total =
        riskScore * weights.risk +
        liquidityScore * weights.liquidity +
        costScore * weights.cost +
        latencyScore * weights.latency +
        reputationScore * weights.reputation;

      return {
        reserve: r,
        score: Math.round(total),
        breakdown: { risk: riskScore, liquidity: Math.round(liquidityScore), cost: costScore, latency: latencyScore, reputation: reputationScore },
      };
    });

    scoring.sort((a, b) => b.score - a.score);
    const best = scoring[0];
    const rest = scoring.slice(1);

    const explanation = this.generateExplanation(best, criteria);

    return {
      selected: best.reserve,
      alternatives: rest.map((s) => s.reserve),
      explanation,
      scoring: scoring.map((s) => ({ reserveId: s.reserve.id, source: s.reserve.source, score: s.score, breakdown: s.breakdown })),
    };
  }

  private getWeights(prioritize?: string) {
    const base = { risk: 0.25, liquidity: 0.2, cost: 0.2, latency: 0.15, reputation: 0.2 };
    if (!prioritize) return base;
    const boosted = { ...base };
    for (const k of Object.keys(boosted) as (keyof typeof base)[]) boosted[k] *= 0.5;
    if (prioritize.toLowerCase() === "risk") boosted.risk = 0.45;
    if (prioritize.toLowerCase() === "liquidity") boosted.liquidity = 0.4;
    if (prioritize.toLowerCase() === "cost") boosted.cost = 0.4;
    if (prioritize.toLowerCase() === "latency") boosted.latency = 0.35;
    if (prioritize.toLowerCase() === "reputation") boosted.reputation = 0.4;
    return boosted;
  }

  private generateExplanation(best: { reserve: ReserveInfo; score: number; breakdown: Record<string, number> }, criteria: ReserveSelectionCriteria): string {
    const r = best.reserve;
    return [
      `Selected ${r.source} reserve (${r.id.slice(-8)}) for ${criteria.amount} ${criteria.currency}.`,
      `Overall score: ${best.score}/100.`,
      `Risk: ${r.riskLevel} (${best.breakdown.risk}/100).`,
      `Liquidity: ${r.availableBalance} available (${best.breakdown.liquidity}/100).`,
      `Cost: ${r.costBps} bps (${best.breakdown.cost}/100).`,
      `Latency: ${r.latencyMs}ms (${best.breakdown.latency}/100).`,
      `Reputation: ${r.reputationScore}/100.`,
      criteria.prioritize ? `Prioritized: ${criteria.prioritize}.` : "Balanced selection.",
    ].join(" ");
  }

  async lockBalance(reserveId: string, amount: string): Promise<ReserveInfo> {
    const row = await db.reserve.findUnique({ where: { id: reserveId } });
    if (!row) throw new Error("Reserve not found");
    const available = Number(row.availableBalance);
    const lockAmount = Number(amount);
    if (available < lockAmount) throw new Error("Insufficient available balance");

    const updated = await db.reserve.update({
      where: { id: reserveId },
      data: {
        availableBalance: String(available - lockAmount),
        lockedBalance: String(Number(row.lockedBalance) + lockAmount),
      },
    });

    await auditService.log({
      action: "reserve.locked",
      resource: "reserve",
      metadata: { reserveId, amount, currency: row.currency },
    });

    return toInfo(updated);
  }

  async releaseBalance(reserveId: string, amount: string): Promise<ReserveInfo> {
    const row = await db.reserve.findUnique({ where: { id: reserveId } });
    if (!row) throw new Error("Reserve not found");
    const updated = await db.reserve.update({
      where: { id: reserveId },
      data: {
        lockedBalance: String(Math.max(0, Number(row.lockedBalance) - Number(amount))),
      },
    });
    return toInfo(updated);
  }

  async settleBalance(reserveId: string, amount: string): Promise<ReserveInfo> {
    const row = await db.reserve.findUnique({ where: { id: reserveId } });
    if (!row) throw new Error("Reserve not found");
    const updated = await db.reserve.update({
      where: { id: reserveId },
      data: {
        lockedBalance: String(Math.max(0, Number(row.lockedBalance) - Number(amount))),
        totalBalance: String(Math.max(0, Number(row.totalBalance) - Number(amount))),
      },
    });

    const bus = getEventBus();
    await bus.publish("reserve.settled", { reserveId, amount, currency: row.currency });

    return toInfo(updated);
  }

  async getOverview() {
    const reserves = await this.list();
    const bySource: Record<string, { count: number; totalAvailable: number }> = {};
    for (const r of reserves) {
      if (!bySource[r.source]) bySource[r.source] = { count: 0, totalAvailable: 0 };
      bySource[r.source].count++;
      bySource[r.source].totalAvailable += Number(r.availableBalance);
    }
    return {
      totalReserves: reserves.length,
      activeReserves: reserves.filter((r) => r.isActive).length,
      bySource,
      totalAvailableByCurrency: reserves.reduce((acc, r) => {
        acc[r.currency] = (acc[r.currency] ?? 0) + Number(r.availableBalance);
        return acc;
      }, {} as Record<string, number>),
    };
  }
}

export const reserveOrchestrationService = new ReserveOrchestrationService();
