/** POST /api/v1/liquidity-providers/:id/collateral — lock collateral */
import { NextRequest } from "next/server";
import { z } from "zod";
import { collateralManagementService } from "@/lib/core/collateral/collateral-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const collateralSchema = z.object({
  currency: z.string().min(3),
  collateralAmount: z.string(),
  reputationScore: z.number().min(0).max(100).default(50),
  verificationStatus: z.enum(["NONE", "BASIC", "FULL", "ENHANCED"]).default("NONE"),
  fraudScore: z.number().min(0).max(100).default(0),
  settlementSuccessRate: z.number().min(0).max(1).default(0),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(collateralSchema, body);
  const position = await collateralManagementService.create({
    liquidityProviderId: id,
    ...input,
  });
  return apiSuccess(position, 201);
}

export const POST = withErrorHandler(handlePost);
