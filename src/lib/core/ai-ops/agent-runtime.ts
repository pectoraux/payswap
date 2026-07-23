/**
 * AIAgentRuntime — unified AI execution framework
 *
 * Pipeline: Agent Recommendation → Risk Evaluation → Policy Engine →
 *           Approval Requirement Check → Execution → Audit + Learning
 *
 * Action Levels: OBSERVE | RECOMMEND | AUTO_EXECUTE_LOW_RISK | REQUIRE_APPROVAL | BLOCK
 */

import { db } from "../../db";
import { safeJsonStringify, parseJsonField } from "../../packages/shared";
import { auditService } from "../audit/audit-service";
import { getEventBus } from "../events/event-bus";

const AI_OPS_EVENTS = {
  DECISION_CREATED: "ai_ops.decision_created",
  DECISION_APPROVED: "ai_ops.decision_approved",
  DECISION_EXECUTED: "ai_ops.decision_executed",
  DECISION_REJECTED: "ai_ops.decision_rejected",
  RISK_PREDICTION: "ai_ops.risk_prediction",
  FORECAST_CREATED: "ai_ops.forecast_created",
} as const;

export enum ActionLevel {
  OBSERVE = "OBSERVE",
  RECOMMEND = "RECOMMEND",
  AUTO_EXECUTE_LOW_RISK = "AUTO_EXECUTE_LOW_RISK",
  REQUIRE_APPROVAL = "REQUIRE_APPROVAL",
  BLOCK = "BLOCK",
}

export enum RiskLevel {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  CRITICAL = "CRITICAL",
}

export class AIAgentRuntime {
  /**
   * Register or get an AI agent.
   */
  async ensureAgent(input: { name: string; agentType: string; description?: string; actionLevel?: string }): Promise<string> {
    let agent = await db.aIAgent.findUnique({ where: { name: input.name } });
    if (!agent) {
      agent = await db.aIAgent.create({
        data: {
          name: input.name,
          agentType: input.agentType,
          description: input.description ?? "",
          actionLevel: input.actionLevel ?? ActionLevel.RECOMMEND,
        },
      });
      await auditService.log({ action: "ai_ops.agent_created", resource: "ai_agent", metadata: { agentId: agent.id, name: input.name, type: input.agentType } });
    }
    return agent.id;
  }

  async getAgent(id: string) {
    return db.aIAgent.findUnique({ where: { id }, include: { policies: { where: { isActive: true } }, performances: { take: 5, orderBy: { createdAt: "desc" } } } });
  }

  async listAgents(filters?: { agentType?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.agentType) where.agentType = filters.agentType;
    if (filters?.status) where.status = filters.status;
    return db.aIAgent.findMany({ where, orderBy: { createdAt: "desc" }, include: { _count: { select: { decisions: true, executions: true } } } });
  }

  /**
   * Create a decision through the full pipeline.
   */
  async createDecision(input: {
    agentId: string;
    decisionType: string;
    description: string;
    recommendation: Record<string, unknown>;
    reasoning: string;
    confidenceScore: number;
    riskLevel?: string;
    targetEntityType?: string;
    targetEntityId?: string;
  }): Promise<{ decisionId: string; status: string; requiresApproval: boolean; actionLevel: string }> {
    const agent = await db.aIAgent.findUnique({ where: { id: input.agentId } });
    if (!agent) throw new Error("Agent not found");
    if (agent.status !== "ACTIVE") throw new Error(`Agent not active: ${agent.status}`);

    const riskLevel = input.riskLevel ?? RiskLevel.LOW;

    // Determine action level based on risk + confidence
    let actionLevel = agent.actionLevel;
    let requiresApproval = false;

    // High risk always requires approval
    if (riskLevel === RiskLevel.HIGH || riskLevel === RiskLevel.CRITICAL) {
      actionLevel = ActionLevel.REQUIRE_APPROVAL;
      requiresApproval = true;
    }
    // Low confidence requires approval
    else if (input.confidenceScore < 0.5) {
      actionLevel = ActionLevel.REQUIRE_APPROVAL;
      requiresApproval = true;
    }
    // Low risk + high confidence → auto-execute if agent allows
    else if (riskLevel === RiskLevel.LOW && input.confidenceScore >= 0.8 && agent.actionLevel === ActionLevel.AUTO_EXECUTE_LOW_RISK) {
      actionLevel = ActionLevel.AUTO_EXECUTE_LOW_RISK;
      requiresApproval = false;
    }
    // BLOCK if agent is in OBSERVE mode
    else if (agent.actionLevel === ActionLevel.OBSERVE) {
      actionLevel = ActionLevel.OBSERVE;
    }
    else if (agent.actionLevel === ActionLevel.BLOCK) {
      actionLevel = ActionLevel.BLOCK;
    }

    const decision = await db.agentDecision.create({
      data: {
        agentId: input.agentId,
        decisionType: input.decisionType,
        description: input.description,
        recommendation: safeJsonStringify(input.recommendation),
        reasoning: input.reasoning,
        confidenceScore: input.confidenceScore,
        riskLevel,
        status: requiresApproval ? "PENDING" : (actionLevel === ActionLevel.AUTO_EXECUTE_LOW_RISK ? "APPROVED" : "PENDING"),
        actionLevel,
        targetEntityType: input.targetEntityType ?? null,
        targetEntityId: input.targetEntityId ?? null,
        requiresApproval,
      },
    });

    // Update agent stats
    await db.aIAgent.update({
      where: { id: input.agentId },
      data: { totalDecisions: { increment: 1 } },
    });

    // If auto-execute, mark as approved
    if (actionLevel === ActionLevel.AUTO_EXECUTE_LOW_RISK && !requiresApproval) {
      await db.agentDecision.update({
        where: { id: decision.id },
        data: { status: "APPROVED", approvedBy: "AUTO", approvedAt: new Date() },
      });
    }

    const bus = getEventBus();
    await bus.publish(AI_OPS_EVENTS.DECISION_CREATED, { decisionId: decision.id, agentId: input.agentId, actionLevel }, { decisionId: decision.id });
    await auditService.log({ action: "ai_ops.decision_created", resource: "agent_decision", metadata: { decisionId: decision.id, agentId: input.agentId, decisionType: input.decisionType, riskLevel, actionLevel } });

    return { decisionId: decision.id, status: decision.status, requiresApproval, actionLevel };
  }

  /**
   * Approve a pending decision.
   */
  async approveDecision(decisionId: string, approverId: string, notes?: string): Promise<{ decisionId: string; status: string }> {
    const decision = await db.agentDecision.findUnique({ where: { id: decisionId } });
    if (!decision) throw new Error("Decision not found");
    if (decision.status !== "PENDING") throw new Error(`Decision not pending: ${decision.status}`);

    const updated = await db.agentDecision.update({
      where: { id: decisionId },
      data: { status: "APPROVED", approvedBy: approverId, approvedAt: new Date() },
    });

    await db.agentApproval.create({
      data: {
        agentId: decision.agentId,
        decisionId,
        approverId,
        approverType: "ADMIN",
        status: "APPROVED",
        reviewNotes: notes ?? "",
        reviewedAt: new Date(),
      },
    });

    const bus = getEventBus();
    await bus.publish(AI_OPS_EVENTS.DECISION_APPROVED, { decisionId, approverId }, { decisionId });
    await auditService.log({ action: "ai_ops.decision_approved", resource: "agent_decision", metadata: { decisionId, approverId } });

    return { decisionId, status: "APPROVED" };
  }

  /**
   * Reject a pending decision.
   */
  async rejectDecision(decisionId: string, approverId: string, reason: string): Promise<{ decisionId: string; status: string }> {
    const decision = await db.agentDecision.findUnique({ where: { id: decisionId } });
    if (!decision) throw new Error("Decision not found");
    if (decision.status !== "PENDING") throw new Error(`Decision not pending: ${decision.status}`);

    await db.agentDecision.update({
      where: { id: decisionId },
      data: { status: "REJECTED", rejectionReason: reason, approvedBy: approverId, approvedAt: new Date() },
    });

    await db.agentApproval.create({
      data: { agentId: decision.agentId, decisionId, approverId, approverType: "ADMIN", status: "REJECTED", reviewNotes: reason, reviewedAt: new Date() },
    });

    // Update agent stats
    await db.aIAgent.update({ where: { id: decision.agentId }, data: { failedExecutions: { increment: 1 } } });

    const bus = getEventBus();
    await bus.publish(AI_OPS_EVENTS.DECISION_REJECTED, { decisionId, reason }, { decisionId });
    await auditService.log({ action: "ai_ops.decision_rejected", resource: "agent_decision", metadata: { decisionId, reason } });

    return { decisionId, status: "REJECTED" };
  }

  /**
   * Execute an approved decision.
   */
  async executeDecision(decisionId: string): Promise<{ executionId: string; status: string }> {
    const decision = await db.agentDecision.findUnique({ where: { id: decisionId } });
    if (!decision) throw new Error("Decision not found");
    if (decision.status !== "APPROVED") throw new Error(`Decision not approved: ${decision.status}`);

    const execution = await db.agentExecution.create({
      data: {
        agentId: decision.agentId,
        decisionId,
        actionType: decision.decisionType,
        targetEntityType: decision.targetEntityType,
        targetEntityId: decision.targetEntityId,
        parameters: decision.recommendation,
        status: "EXECUTING",
      },
    });

    await db.agentDecision.update({ where: { id: decisionId }, data: { status: "EXECUTED", executionId: execution.id, executedAt: new Date() } });

    // Mock execution — in production this would call the actual service
    await db.agentExecution.update({
      where: { id: execution.id },
      data: { status: "SUCCESS", result: safeJsonStringify({ executed: true, timestamp: new Date().toISOString() }), completedAt: new Date() },
    });

    // Update agent stats
    await db.aIAgent.update({ where: { id: decision.agentId }, data: { successfulExecutions: { increment: 1 } } });

    // Learn from outcome
    if (decision.agentId) {
      await this.recordMemory(decision.agentId, "OUTCOME", { decisionId, outcome: "SUCCESS", decisionType: decision.decisionType }, ["success", decision.decisionType.toLowerCase()]);
    }

    const bus = getEventBus();
    await bus.publish(AI_OPS_EVENTS.DECISION_EXECUTED, { decisionId, executionId: execution.id }, { decisionId, executionId: execution.id });
    await auditService.log({ action: "ai_ops.decision_executed", resource: "agent_execution", metadata: { decisionId, executionId: execution.id, actionType: decision.decisionType } });

    return { executionId: execution.id, status: "SUCCESS" };
  }

  /**
   * Record a memory for an agent (learning system).
   */
  async recordMemory(agentId: string, memoryType: string, content: Record<string, unknown>, tags?: string[]): Promise<string> {
    const memory = await db.agentMemory.create({
      data: {
        agentId,
        memoryType,
        content: safeJsonStringify(content),
        tags: safeJsonStringify(tags ?? []),
      },
    });
    return memory.id;
  }

  /**
   * Retrieve relevant memories for an agent.
   */
  async recallMemories(agentId: string, tags?: string[], memoryType?: string, limit = 10): Promise<unknown[]> {
    const where: Record<string, unknown> = { agentId };
    if (memoryType) where.memoryType = memoryType;
    const memories = await db.agentMemory.findMany({ where, orderBy: [{ relevanceScore: "desc" }, { createdAt: "desc" }], take: limit });

    // Filter by tags if provided
    let filtered = memories;
    if (tags && tags.length > 0) {
      filtered = memories.filter((m) => {
        const memTags = parseJsonField(m.tags, []);
        return tags.some((t) => memTags.includes(t));
      });
    }

    // Update access count
    for (const m of filtered) {
      await db.agentMemory.update({ where: { id: m.id }, data: { timesAccessed: { increment: 1 }, lastAccessedAt: new Date() } });
    }

    return filtered.map((m) => ({ ...m, content: parseJsonField(m.content, {}), tags: parseJsonField(m.tags, []) }));
  }

  /**
   * Create a risk prediction.
   */
  async createRiskPrediction(input: {
    agentId?: string;
    entityType: string;
    entityId: string;
    riskType: string;
    probability: number;
    riskLevel?: string;
    description: string;
    mitigations?: string[];
    validUntil?: Date;
  }): Promise<string> {
    const prediction = await db.riskPrediction.create({
      data: {
        agentId: input.agentId ?? null,
        entityType: input.entityType,
        entityId: input.entityId,
        riskType: input.riskType,
        probability: input.probability,
        riskLevel: input.riskLevel ?? (input.probability > 0.7 ? RiskLevel.HIGH : input.probability > 0.4 ? RiskLevel.MEDIUM : RiskLevel.LOW),
        description: input.description,
        mitigations: safeJsonStringify(input.mitigations ?? []),
        validUntil: input.validUntil ?? null,
      },
    });

    const bus = getEventBus();
    await bus.publish(AI_OPS_EVENTS.RISK_PREDICTION, { predictionId: prediction.id, riskType: input.riskType, probability: input.probability }, { predictionId: prediction.id });
    return prediction.id;
  }

  /**
   * Create a liquidity forecast.
   */
  async createForecast(input: {
    agentId?: string;
    country: string;
    currency: string;
    currentLiquidity: string;
    predictedDemand: string;
    predictedShortage?: string;
    hoursToShortage?: number;
    recommendedActions?: string[];
    confidence: number;
    forecastHorizonHours?: number;
  }): Promise<string> {
    const forecast = await db.liquidityForecast.create({
      data: {
        agentId: input.agentId ?? null,
        country: input.country,
        currency: input.currency,
        currentLiquidity: input.currentLiquidity,
        predictedDemand: input.predictedDemand,
        predictedShortage: input.predictedShortage ?? null,
        hoursToShortage: input.hoursToShortage ?? null,
        recommendedActions: safeJsonStringify(input.recommendedActions ?? []),
        confidence: input.confidence,
        forecastHorizonHours: input.forecastHorizonHours ?? 72,
      },
    });

    const bus = getEventBus();
    await bus.publish(AI_OPS_EVENTS.FORECAST_CREATED, { forecastId: forecast.id, country: input.country }, { forecastId: forecast.id });
    return forecast.id;
  }

  /**
   * Create a network optimization recommendation.
   */
  async createOptimization(input: {
    agentId?: string;
    optimizationType: string;
    description: string;
    beforeState: Record<string, unknown>;
    afterState: Record<string, unknown>;
    improvement: Record<string, unknown>;
  }): Promise<string> {
    const opt = await db.networkOptimization.create({
      data: {
        agentId: input.agentId ?? null,
        optimizationType: input.optimizationType,
        description: input.description,
        beforeState: safeJsonStringify(input.beforeState),
        afterState: safeJsonStringify(input.afterState),
        improvement: safeJsonStringify(input.improvement),
      },
    });
    return opt.id;
  }

  /**
   * Get dashboard stats for AI operations.
   */
  async getStats() {
    const agents = await db.aIAgent.count({ where: { status: "ACTIVE" } });
    const totalDecisions = await db.agentDecision.count();
    const pendingDecisions = await db.agentDecision.count({ where: { status: "PENDING" } });
    const executedDecisions = await db.agentDecision.count({ where: { status: "EXECUTED" } });
    const autoExecuted = await db.agentDecision.count({ where: { actionLevel: ActionLevel.AUTO_EXECUTE_LOW_RISK } });
    const totalExecutions = await db.agentExecution.count();
    const successfulExecutions = await db.agentExecution.count({ where: { status: "SUCCESS" } });
    const riskPredictions = await db.riskPrediction.count({ where: { resolvedAt: null } });
    const forecasts = await db.liquidityForecast.count();
    const optimizations = await db.networkOptimization.count({ where: { status: "PENDING" } });
    const memories = await db.agentMemory.count();
    return {
      agents, totalDecisions, pendingDecisions, executedDecisions, autoExecuted,
      totalExecutions, successfulExecutions, riskPredictions, forecasts, optimizations, memories,
      successRate: totalExecutions > 0 ? successfulExecutions / totalExecutions : 0,
    };
  }

  async listDecisions(filters?: { agentId?: string; status?: string; riskLevel?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.agentId) where.agentId = filters.agentId;
    if (filters?.status) where.status = filters.status;
    if (filters?.riskLevel) where.riskLevel = filters.riskLevel;
    return db.agentDecision.findMany({ where, orderBy: { createdAt: "desc" }, take: 50, include: { agent: { select: { name: true, agentType: true } } } });
  }

  async listExecutions(filters?: { agentId?: string; status?: string }) {
    const where: Record<string, unknown> = {};
    if (filters?.agentId) where.agentId = filters.agentId;
    if (filters?.status) where.status = filters.status;
    return db.agentExecution.findMany({ where, orderBy: { createdAt: "desc" }, take: 50, include: { agent: { select: { name: true, agentType: true } } } });
  }

  async listRiskPredictions(filters?: { riskType?: string; riskLevel?: string }) {
    const where: Record<string, unknown> = { resolvedAt: null };
    if (filters?.riskType) where.riskType = filters.riskType;
    if (filters?.riskLevel) where.riskLevel = filters.riskLevel;
    return db.riskPrediction.findMany({ where, orderBy: { probability: "desc" }, take: 50 });
  }

  async listForecasts(country?: string) {
    const where = country ? { country } : {};
    return db.liquidityForecast.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  async listOptimizations(status?: string) {
    const where = status ? { status } : {};
    return db.networkOptimization.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }

  async listMemories(agentId?: string, memoryType?: string) {
    const where: Record<string, unknown> = {};
    if (agentId) where.agentId = agentId;
    if (memoryType) where.memoryType = memoryType;
    return db.agentMemory.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  }
}

export const aiAgentRuntime = new AIAgentRuntime();
export { AI_OPS_EVENTS };
