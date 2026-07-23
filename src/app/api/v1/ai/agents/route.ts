/** GET /api/v1/ai/agents + POST (ensure agent) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { aiAgentRuntime } from "@/lib/core/ai-ops/agent-runtime";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const ensureSchema = z.object({ name: z.string(), agentType: z.string(), description: z.string().optional(), actionLevel: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) { const s = await aiAgentRuntime.getStats(); return apiSuccess(s); }
  const agentType = searchParams.get("agentType") ?? undefined;
  const agents = await aiAgentRuntime.listAgents({ agentType });
  return apiSuccess(agents);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(ensureSchema, body);
  const agentId = await aiAgentRuntime.ensureAgent(input);
  return apiSuccess({ agentId }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
