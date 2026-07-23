/** GET /api/v1/ai/decisions + POST (create decision) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { aiAgentRuntime } from "@/lib/core/ai-ops/agent-runtime";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  agentId: z.string(), decisionType: z.string(), description: z.string(),
  recommendation: z.record(z.string(), z.any()), reasoning: z.string(),
  confidenceScore: z.number().min(0).max(1), riskLevel: z.string().optional(),
  targetEntityType: z.string().optional(), targetEntityId: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const riskLevel = searchParams.get("riskLevel") ?? undefined;
  const decisions = await aiAgentRuntime.listDecisions({ agentId, status, riskLevel });
  return apiSuccess(decisions);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const result = await aiAgentRuntime.createDecision(input);
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
