/** POST /api/v1/collateral/lock + POST /api/v1/collateral/release */
import { NextRequest } from "next/server";
import { z } from "zod";
import { getCollateralProvider } from "@/lib/core/collateral-provider/reserve-collateral-provider";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const lockSchema = z.object({
  providerId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  network: z.string().default("mock"),
});

const releaseSchema = z.object({
  providerId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  network: z.string().default("mock"),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(lockSchema, body);
  const provider = getCollateralProvider(input.network);
  const result = await provider.lockCollateral({ providerId: input.providerId, amount: input.amount, currency: input.currency });
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
