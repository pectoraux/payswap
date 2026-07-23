/**
 * InsuranceRiskAgent — AI agent for insurance risk assessment
 *
 * Before transaction: predict failure probability
 * During claim: analyze evidence
 * After decision: recommend sanctions
 *
 * Advisory only — human/community governance remains final.
 */

import { AgentType } from "../../packages/shared/m3";
import { aiRecommendationService } from "../agents/agent-service";

export interface FailurePrediction {
  providerId: string;
  failureProbability: number; // 0-1
  riskFactors: string[];
  recommendation: "PROCEED" | "PROCEED_WITH_CAUTION" | "REQUIRE_ADDITIONAL_COLLATERAL" | "REJECT";
  reasoning: string;
}

export interface EvidenceAnalysis {
  claimId: string;
  evidenceStrength: number; // 0-1
  supportingEvidence: number;
  contradictingEvidence: number;
  recommendation: "APPROVE" | "REJECT" | "INVESTIGATE_FURTHER";
  reasoning: string;
}

export interface SanctionRecommendation {
  providerId: string;
  claimId: string;
  recommendedPenalty: string;
  severity: number;
  reasoning: string;
}

export class InsuranceRiskAgent {
  readonly type = AgentType.RISK;

  /**
   * Predict failure probability for a transaction.
   */
  async predictFailure(input: {
    providerId: string;
    amount: string;
    providerReputation: number;
    providerExposure: number;
    providerMaxCapacity: number;
    historicalFailureRate: number;
  }): Promise<FailurePrediction> {
    const utilization = input.providerMaxCapacity > 0 ? input.providerExposure / input.providerMaxCapacity : 0;
    const repFactor = Math.max(0, (100 - input.providerReputation) / 100);
    const utilizationFactor = utilization * 0.5;
    const historyFactor = input.historicalFailureRate;

    const failureProbability = Math.min(0.95, repFactor * 0.3 + utilizationFactor * 0.3 + historyFactor * 0.4);

    const riskFactors: string[] = [];
    if (input.providerReputation < 50) riskFactors.push("Low reputation score");
    if (utilization > 0.8) riskFactors.push("High capacity utilization");
    if (input.historicalFailureRate > 0.1) riskFactors.push("Elevated historical failure rate");

    let recommendation: FailurePrediction["recommendation"] = "PROCEED";
    if (failureProbability > 0.7) recommendation = "REJECT";
    else if (failureProbability > 0.4) recommendation = "REQUIRE_ADDITIONAL_COLLATERAL";
    else if (failureProbability > 0.2) recommendation = "PROCEED_WITH_CAUTION";

    const reasoning = `Failure probability ${failureProbability.toFixed(2)} based on reputation (${input.providerReputation}/100), utilization (${(utilization * 100).toFixed(0)}%), and historical failure rate (${(input.historicalFailureRate * 100).toFixed(1)}%). Risk factors: ${riskFactors.join(", ") || "none"}.`;

    return {
      providerId: input.providerId,
      failureProbability,
      riskFactors,
      recommendation,
      reasoning,
    };
  }

  /**
   * Analyze evidence for a claim.
   */
  async analyzeEvidence(input: {
    claimId: string;
    evidenceCount: number;
    evidenceTypes: string[];
    claimantRiskScore: number;
    providerReputation: number;
  }): Promise<EvidenceAnalysis> {
    // Simple heuristic: more evidence = stronger case
    const strength = Math.min(1, input.evidenceCount / 5);
    const claimantCredibility = Math.max(0, 1 - input.claimantRiskScore / 100);
    const providerCredibility = input.providerReputation / 100;

    const evidenceStrength = (strength * 0.4 + claimantCredibility * 0.3 + (1 - providerCredibility) * 0.3);

    let recommendation: EvidenceAnalysis["recommendation"] = "INVESTIGATE_FURTHER";
    if (evidenceStrength > 0.6) recommendation = "APPROVE";
    else if (evidenceStrength < 0.3) recommendation = "REJECT";

    const reasoning = `Evidence strength ${evidenceStrength.toFixed(2)} based on ${input.evidenceCount} evidence items, claimant credibility ${claimantCredibility.toFixed(2)}, provider credibility ${providerCredibility.toFixed(2)}.`;

    return {
      claimId: input.claimId,
      evidenceStrength,
      supportingEvidence: input.evidenceCount,
      contradictingEvidence: 0,
      recommendation,
      reasoning,
    };
  }

  /**
   * Recommend sanctions for a provider after a claim is approved.
   */
  async recommendSanction(input: {
    providerId: string;
    claimId: string;
    claimReason: string;
    claimAmount: string;
    providerHistory: { totalClaims: number; approvedClaims: number; previousPenalties: number };
  }): Promise<SanctionRecommendation> {
    let recommendedPenalty = "WARNING";
    let severity = 0.2;

    if (input.claimReason === "PROVIDER_FRAUD") {
      recommendedPenalty = "COLLATERAL_SLASH";
      severity = 0.75;
    } else if (input.claimReason === "FAILED_PAYMENT") {
      recommendedPenalty = "CAPACITY_REDUCTION";
      severity = 0.4;
    } else if (input.claimReason === "DELAY") {
      recommendedPenalty = "WARNING";
      severity = 0.15;
    }

    // Escalate for repeat offenders
    if (input.providerHistory.approvedClaims > 3) {
      severity = Math.min(1, severity + 0.2);
      if (recommendedPenalty === "WARNING") recommendedPenalty = "CAPACITY_REDUCTION";
      if (recommendedPenalty === "CAPACITY_REDUCTION") recommendedPenalty = "COLLATERAL_SLASH";
    }

    const reasoning = `Recommended ${recommendedPenalty} (severity ${severity.toFixed(2)}) for provider ${input.providerId} based on claim reason ${input.claimReason}, amount ${input.claimAmount}, and history (${input.providerHistory.approvedClaims} approved claims, ${input.providerHistory.previousPenalties} previous penalties).`;

    return {
      providerId: input.providerId,
      claimId: input.claimId,
      recommendedPenalty,
      severity,
      reasoning,
    };
  }

  /**
   * Persist a risk recommendation as an AI recommendation.
   */
  async persistRecommendation(input: {
    recommendationType: string;
    payload: Record<string, unknown>;
    reasoning: string;
    confidenceScore: number;
  }) {
    return aiRecommendationService.create({
      agentType: AgentType.RISK,
      recommendationType: input.recommendationType,
      payload: input.payload,
      reasoning: input.reasoning,
      confidenceScore: input.confidenceScore,
    });
  }
}

export const insuranceRiskAgent = new InsuranceRiskAgent();
