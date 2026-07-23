/** GET /api/v1/ai/memory */
import { NextRequest } from "next/server";
import { aiAgentRuntime } from "@/lib/core/ai-ops/agent-runtime";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId") ?? undefined;
  const memoryType = searchParams.get("memoryType") ?? undefined;
  const result = await aiAgentRuntime.listMemories(agentId, memoryType);
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
