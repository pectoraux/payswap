/** GET /api/v1/network/expansion — AI expansion recommendations */
import { NextRequest } from "next/server";
import { networkExpansionAgent } from "@/lib/core/agents/network-expansion-agent";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const recommend = searchParams.get("recommend") === "true";
  if (recommend) {
    const rec = await networkExpansionAgent.recommend();
    return apiSuccess(rec);
  }
  const recs = await networkExpansionAgent.analyze();
  return apiSuccess(recs);
}

export const GET = withErrorHandler(handleGet);
