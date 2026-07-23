/**
 * AI Agent Interfaces — Milestone 3
 *
 * Advisory only. Agents provide recommendations, NOT direct execution.
 * Flow: Recommendation → Policy Engine → Execution
 *
 * Every recommendation has: reasoning, confidence score, audit record.
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { AgentType, type AgentRecommendation } from "../../packages/shared/m3";
import { auditService } from "../audit/audit-service";

// ============================================================================
// RECOMMENDATION PAYLOADS
// ============================================================================

export interface ReserveSelectionRecommendation {
  virtualReserveId: string;
  sourceType: string;
  estimatedSavings: string;
  reasoning: string;
}

export interface RouteOptimizationRecommendation {
  currentRoute: string;
  suggestedRoute: string;
  estimatedImprovement: string;
  reasoning: string;
}

export interface RiskAlertRecommendation {
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  entity: string;
  issue: string;
  recommendedAction: string;
  reasoning: string;
}

export interface TreasuryRecommendation {
  action: "REBALANCE" | "TOP_UP" | "WITHDRAW" | "HEDGE";
  currency: string;
  amount: string;
  reasoning: string;
}

// ============================================================================
// AGENT INTERFACES
// ============================================================================

export interface LiquidityAgentInterface {
  readonly type: AgentType.LIQUIDITY;
  recommendReserveSelection(input: { currency: string; amount: string }): Promise<ReserveSelectionRecommendation>;
}

export interface TreasuryAgentInterface {
  readonly type: AgentType.TREASURY;
  recommendTreasuryAction(input: { currency: string }): Promise<TreasuryRecommendation>;
}

export interface RoutingAgentInterface {
  readonly type: AgentType.ROUTING;
  recommendRouteOptimization(input: { origin: string; destination: string }): Promise<RouteOptimizationRecommendation>;
}

export interface RiskAgentInterface {
  readonly type: AgentType.RISK;
  assessRisk(input: { entityId: string; amount: string }): Promise<RiskAlertRecommendation>;
}

// ============================================================================
// MOCK AGENT IMPLEMENTATIONS
// ============================================================================

export class LiquidityAgent implements LiquidityAgentInterface {
  readonly type = AgentType.LIQUIDITY;

  async recommendReserveSelection(input: { currency: string; amount: string }): Promise<ReserveSelectionRecommendation> {
    // Mock: recommend the cheapest source type
    return {
      virtualReserveId: "recommended-virtual-reserve",
      sourceType: "MERCHANT_CONTRIBUTED",
      estimatedSavings: String(Math.floor(Number(input.amount) * 0.005)),
      reasoning: `Merchant-contributed reserves offer lowest cost for ${input.amount} ${input.currency}. Estimated savings vs partner PSP: ${Math.floor(Number(input.amount) * 0.005)} base units.`,
    };
  }
}

export class TreasuryAgent implements TreasuryAgentInterface {
  readonly type = AgentType.TREASURY;

  async recommendTreasuryAction(input: { currency: string }): Promise<TreasuryRecommendation> {
    return {
      action: "REBALANCE",
      currency: input.currency,
      amount: "100000",
      reasoning: `Treasury balance for ${input.currency} is below optimal threshold. Recommend rebalancing by moving 100000 from surplus reserves.`,
    };
  }
}

export class RoutingAgent implements RoutingAgentInterface {
  readonly type = AgentType.ROUTING;

  async recommendRouteOptimization(input: { origin: string; destination: string }): Promise<RouteOptimizationRecommendation> {
    return {
      currentRoute: `${input.origin} → PAYSWAP → ${input.destination}`,
      suggestedRoute: `${input.origin} → MERCHANT_RESERVE → STABLECOIN_BRIDGE → ${input.destination}`,
      estimatedImprovement: "12% cost reduction, 30% latency improvement",
      reasoning: `Alternative route via merchant reserve + stablecoin bridge reduces cost by 12% and improves latency by 30% based on historical patterns.`,
    };
  }
}

export class RiskAgent implements RiskAgentInterface {
  readonly type = AgentType.RISK;

  async assessRisk(input: { entityId: string; amount: string }): Promise<RiskAlertRecommendation> {
    const amount = Number(input.amount);
    let severity: RiskAlertRecommendation["severity"] = "LOW";
    if (amount > 1000000) severity = "CRITICAL";
    else if (amount > 100000) severity = "HIGH";
    else if (amount > 10000) severity = "MEDIUM";

    return {
      severity,
      entity: input.entityId,
      issue: `Transaction amount ${input.amount} exceeds ${severity.toLowerCase()} threshold`,
      recommendedAction: severity === "CRITICAL" || severity === "HIGH" ? "Require enhanced KYC and manual review" : "Proceed with standard checks",
      reasoning: `Risk assessment based on amount thresholds. Entity ${input.entityId} transacting ${input.amount} triggers ${severity} risk level.`,
    };
  }
}

// ============================================================================
// AGENT REGISTRY
// ============================================================================

const agentRegistry = new Map<AgentType, LiquidityAgentInterface | TreasuryAgentInterface | RoutingAgentInterface | RiskAgentInterface>();

export function registerAgent<T extends LiquidityAgentInterface | TreasuryAgentInterface | RoutingAgentInterface | RiskAgentInterface>(agent: T): void {
  agentRegistry.set(agent.type, agent);
}

export function getAgent<T extends AgentType>(type: T) {
  const agent = agentRegistry.get(type);
  if (!agent) throw new Error(`Agent not registered: ${type}`);
  return agent;
}

// Auto-register mock agents
registerAgent(new LiquidityAgent());
registerAgent(new TreasuryAgent());
registerAgent(new RoutingAgent());
registerAgent(new RiskAgent());

// ============================================================================
// RECOMMENDATION SERVICE — persists & audits every recommendation
// ============================================================================

export class AIRecommendationService {
  async create(input: {
    agentType: AgentType;
    recommendationType: string;
    payload: Record<string, unknown>;
    reasoning: string;
    confidenceScore: number;
    intentId?: string;
    virtualReserveId?: string;
  }): Promise<AgentRecommendation> {
    if (input.confidenceScore < 0 || input.confidenceScore > 1) throw new Error("Confidence must be 0-1");

    const row = await db.aIRecommendation.create({
      data: {
        agentType: input.agentType,
        recommendationType: input.recommendationType,
        payload: safeJsonStringify(input.payload),
        reasoning: input.reasoning,
        confidenceScore: input.confidenceScore,
        status: "PENDING",
        intentId: input.intentId ?? null,
        virtualReserveId: input.virtualReserveId ?? null,
      },
    });

    await auditService.log({
      action: "ai.recommendation_created",
      resource: "ai_recommendation",
      metadata: { recommendationId: row.id, agentType: input.agentType, confidence: input.confidenceScore },
    });

    return this.toInfo(row);
  }

  async approve(id: string): Promise<AgentRecommendation> {
    const updated = await db.aIRecommendation.update({
      where: { id },
      data: { status: "APPROVED", reviewedAt: new Date() },
    });
    await auditService.log({ action: "ai.recommendation_approved", resource: "ai_recommendation", metadata: { recommendationId: id } });
    return this.toInfo(updated);
  }

  async reject(id: string, reason?: string): Promise<AgentRecommendation> {
    const updated = await db.aIRecommendation.update({
      where: { id },
      data: { status: "REJECTED", reviewedAt: new Date() },
    });
    await auditService.log({ action: "ai.recommendation_rejected", resource: "ai_recommendation", metadata: { recommendationId: id, reason } });
    return this.toInfo(updated);
  }

  async markExecuted(id: string): Promise<AgentRecommendation> {
    const updated = await db.aIRecommendation.update({
      where: { id },
      data: { status: "EXECUTED" },
    });
    await auditService.log({ action: "ai.recommendation_executed", resource: "ai_recommendation", metadata: { recommendationId: id } });
    return this.toInfo(updated);
  }

  async getById(id: string): Promise<AgentRecommendation | null> {
    const row = await db.aIRecommendation.findUnique({ where: { id } });
    return row ? this.toInfo(row) : null;
  }

  async list(filters?: { agentType?: AgentType; status?: string }): Promise<AgentRecommendation[]> {
    const where: Record<string, unknown> = {};
    if (filters?.agentType) where.agentType = filters.agentType;
    if (filters?.status) where.status = filters.status;
    const rows = await db.aIRecommendation.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return rows.map(this.toInfo);
  }

  private toInfo(row: {
    id: string; agentType: string; recommendationType: string; payload: string;
    reasoning: string; confidenceScore: number; status: string;
    intentId: string | null; virtualReserveId: string | null; createdAt: Date;
  }): AgentRecommendation {
    return {
      id: row.id,
      agentType: row.agentType as AgentType,
      recommendationType: row.recommendationType,
      payload: parseJsonField(row.payload, {}),
      reasoning: row.reasoning,
      confidenceScore: row.confidenceScore,
      status: row.status as AgentRecommendation["status"],
      intentId: row.intentId,
      virtualReserveId: row.virtualReserveId,
      createdAt: row.createdAt.toISOString(),
    };
  }
}

export const aiRecommendationService = new AIRecommendationService();
