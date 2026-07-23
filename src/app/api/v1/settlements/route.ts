/** GET /api/v1/settlements + GET /:id */
import { NextRequest } from "next/server";
import { settlementEngine } from "@/lib/core/settlement/settlement-engine";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) {
    const s = await settlementEngine.getStats();
    return apiSuccess(s);
  }
  const settlements = await settlementEngine.list();
  return apiSuccess(settlements);
}

export const GET = withErrorHandler(handleGet);
