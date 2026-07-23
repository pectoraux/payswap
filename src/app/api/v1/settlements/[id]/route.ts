/** GET /api/v1/settlements/:id */
import { NextRequest } from "next/server";
import { settlementEngine } from "@/lib/core/settlement/settlement-engine";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const settlement = await settlementEngine.getById(id);
  if (!settlement) throw new NotFoundError("Settlement");
  return apiSuccess(settlement);
}

export const GET = withErrorHandler(handleGet);
