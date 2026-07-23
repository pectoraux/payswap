/** POST /api/v1/claims-governance + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { claimService } from "@/lib/core/claim/claim-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const submitSchema = z.object({
  claimantId: z.string(),
  settlementId: z.string().optional(),
  paymentIntentId: z.string().optional(),
  providerId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  reason: z.enum(["FAILED_PAYMENT", "PROVIDER_FRAUD", "DELAY", "INCORRECT_SETTLEMENT", "OTHER"]),
  description: z.string(),
  evidence: z.array(z.object({ type: z.string(), description: z.string(), metadata: z.record(z.string(), z.any()).optional() })).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const claims = await claimService.list({ providerId, status });
  return apiSuccess(claims);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(submitSchema, body);
  const claim = await claimService.submit(input);
  return apiSuccess(claim, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
