/** GET /api/v1/ai-recommendations + POST (create/approve/reject) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { aiRecommendationService } from "@/lib/core/agents/agent-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { AgentType } from "@/lib/packages/shared/m3";

const createSchema = z.object({
  agentType: z.nativeEnum(AgentType),
  recommendationType: z.string(),
  payload: z.record(z.string(), z.any()).default({}),
  reasoning: z.string(),
  confidenceScore: z.number().min(0).max(1),
  intentId: z.string().optional(),
  virtualReserveId: z.string().optional(),
});

const actionSchema = z.object({
  action: z.enum(["approve", "reject", "execute"]),
  reason: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const agentType = searchParams.get("agentType") as AgentType | null;
  const status = searchParams.get("status") ?? undefined;
  const recs = await aiRecommendationService.list({ agentType: agentType ?? undefined, status });
  return apiSuccess(recs);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));

  // Check if this is an action on an existing recommendation
  if (body.action && body.recommendationId) {
    const input = validate(actionSchema, body);
    let rec;
    if (input.action === "approve") rec = await aiRecommendationService.approve(body.recommendationId);
    else if (input.action === "reject") rec = await aiRecommendationService.reject(body.recommendationId, input.reason);
    else rec = await aiRecommendationService.markExecuted(body.recommendationId);
    return apiSuccess(rec);
  }

  // Otherwise create a new recommendation
  const input = validate(createSchema, body);
  const rec = await aiRecommendationService.create(input);
  return apiSuccess(rec, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
