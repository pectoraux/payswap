/** GET /api/v1/ai/risk */
import { NextRequest } from "next/server";
import { aiAgentRuntime } from "@/lib/core/ai-ops/agent-runtime";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const riskType = searchParams.get("riskType") ?? undefined;
  const riskLevel = searchParams.get("riskLevel") ?? undefined;
  const result = await aiAgentRuntime.listRiskPredictions({ riskType, riskLevel });
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
