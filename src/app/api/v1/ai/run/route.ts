/** POST /api/v1/ai/run — run all autonomous agents */
import { NextRequest } from "next/server";
import { runAllAgents } from "@/lib/core/ai-ops/autonomous-agents";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const result = await runAllAgents();
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
