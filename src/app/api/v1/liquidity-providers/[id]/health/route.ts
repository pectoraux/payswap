/** GET /api/v1/liquidity-providers/:id/health */
import { NextRequest } from "next/server";
import { liquidityProviderService } from "@/lib/core/liquidity/liquidity-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const health = await liquidityProviderService.getHealth(id);
  if (!health) throw new NotFoundError("Liquidity provider");
  return apiSuccess(health);
}

export const GET = withErrorHandler(handleGet);
