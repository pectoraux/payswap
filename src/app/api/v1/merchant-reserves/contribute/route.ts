/** POST /api/v1/merchant-reserves/contribute — merchant contributes liquidity */
import { NextRequest } from "next/server";
import { z } from "zod";
import { merchantReserveContributionService } from "@/lib/core/virtual-reserve/merchant-contribution-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const contributeSchema = z.object({
  merchantId: z.string().min(1),
  currency: z.string().min(3),
  percentage: z.number().min(0).max(1),
  amount: z.string(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(contributeSchema, body);
  const contribution = await merchantReserveContributionService.contribute(input);
  return apiSuccess(contribution, 201);
}

export const POST = withErrorHandler(handlePost);
