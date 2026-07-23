/** GET /api/v1/liquidity-providers/:id/dashboard */
import { NextRequest } from "next/server";
import { liquidityProviderService } from "@/lib/core/liquidity/liquidity-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const dashboard = await liquidityProviderService.getDashboard(id);
  if (!dashboard) throw new NotFoundError("Liquidity provider");
  return apiSuccess(dashboard);
}

export const GET = withErrorHandler(handleGet);
