/** GET /api/v1/reputation + POST (update) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { reputationService } from "@/lib/core/reputation/reputation-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const updateSchema = z.object({
  action: z.enum(["get_or_create", "record_success", "record_fraud", "update"]),
  entityType: z.string(),
  entityId: z.string(),
  transactionSuccess: z.number().optional(),
  fraudHistory: z.number().optional(),
  settlementSpeed: z.number().optional(),
  chargebackRate: z.number().optional(),
  disputeRate: z.number().optional(),
  verificationLevel: z.number().optional(),
  liquidityReliability: z.number().optional(),
  transactionCountDelta: z.number().optional(),
  fraudScoreIncrease: z.number().optional(),
  settlementSpeedScore: z.number().optional(),
  communityProviderId: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const entityType = searchParams.get("entityType") ?? undefined;
  const tier = searchParams.get("tier") ?? undefined;
  const minScore = searchParams.get("minScore") ? Number(searchParams.get("minScore")) : undefined;
  const scores = await reputationService.list({ entityType, tier: tier as never, minScore });
  return apiSuccess(scores);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(updateSchema, body);
  let result;
  if (input.action === "get_or_create") result = await reputationService.getOrCreate(input.entityType, input.entityId, input.communityProviderId);
  else if (input.action === "record_success") result = await reputationService.recordSuccess(input.entityType, input.entityId, input.settlementSpeedScore ?? 80);
  else if (input.action === "record_fraud") result = await reputationService.recordFraud(input.entityType, input.entityId, input.fraudScoreIncrease ?? 20);
  else result = await reputationService.update(input.entityType, input.entityId, input);
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
