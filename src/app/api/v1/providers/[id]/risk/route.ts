/** GET /api/v1/providers/:id/risk + GET /api/v1/providers/:id/penalties */
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;

  // Get provider risk snapshot
  const snapshot = await db.riskSnapshot.findFirst({ where: { providerId: id }, orderBy: { snapshotAt: "desc" } });
  // Get active penalties
  const penalties = await db.providerPenalty.findMany({ where: { providerId: id, status: "ACTIVE" }, orderBy: { createdAt: "desc" } });
  // Get exposure
  const exposure = await db.providerExposure.findFirst({ where: { providerId: id }, orderBy: { createdAt: "desc" } });
  // Get escrow
  const escrow = await db.collateralEscrow.findFirst({ where: { providerId: id } });
  // Get reputation
  const reputation = await db.reputationScore.findFirst({ where: { entityType: "COMMUNITY", entityId: id } });

  return apiSuccess({
    providerId: id,
    riskSnapshot: snapshot ? {
      overallRisk: snapshot.overallRisk,
      recommendedAction: snapshot.recommendedAction,
      components: {
        reputationRisk: snapshot.reputationRisk,
        settlementRisk: snapshot.settlementRisk,
        collateralUtilization: snapshot.collateralUtilization,
        fraudRisk: snapshot.fraudRisk,
        chargebackRisk: snapshot.chargebackRisk,
        disputeRisk: snapshot.disputeRisk,
        appealRisk: snapshot.appealRisk,
        liquidityRisk: snapshot.liquidityRisk,
        pspRisk: snapshot.pspRisk,
        networkRisk: snapshot.networkRisk,
      },
      snapshotAt: snapshot.snapshotAt.toISOString(),
    } : null,
    activePenalties: penalties.map((p) => ({
      id: p.id,
      penaltyType: p.penaltyType,
      severity: p.severity,
      description: p.description,
      capacityReduction: p.capacityReduction,
      collateralSlash: p.collateralSlash,
      reputationReduction: p.reputationReduction,
      suspensionDays: p.suspensionDays,
      status: p.status,
      executedAt: p.executedAt.toISOString(),
    })),
    exposure: exposure ? {
      currentExposure: exposure.currentExposure,
      maxExposure: exposure.maxExposure,
      availableCapacity: exposure.availableCapacity,
      peakExposure: exposure.peakExposure,
      utilizationRate: Number(exposure.maxExposure) > 0 ? Number(exposure.currentExposure) / Number(exposure.maxExposure) : 0,
    } : null,
    escrow: escrow ? {
      operationalCollateral: escrow.operationalCollateral,
      insuranceCollateral: escrow.insuranceCollateral,
      totalCollateral: escrow.totalCollateral,
      maxCapacity: escrow.maxCapacity,
      status: escrow.status,
    } : null,
    reputation: reputation ? {
      overallScore: reputation.overallScore,
      tier: reputation.tier,
      transactionCount: reputation.transactionCount,
    } : null,
  });
}

export const GET = withErrorHandler(handleGet);
