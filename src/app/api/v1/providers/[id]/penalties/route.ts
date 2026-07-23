/** GET /api/v1/providers/:id/penalties */
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const penalties = await db.providerPenalty.findMany({ where: { providerId: id }, orderBy: { createdAt: "desc" } });
  return apiSuccess(penalties.map((p) => ({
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
    expiresAt: p.expiresAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
  })));
}

export const GET = withErrorHandler(handleGet);
