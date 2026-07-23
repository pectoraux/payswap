/** GET /api/v1/community-providers/:id/capacity */
import { NextRequest } from "next/server";
import { communityProviderService } from "@/lib/core/community/community-provider-service";
import { liquidityCapacityService } from "@/lib/core/community/liquidity-capacity-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const baseCapacity = await communityProviderService.getCapacity(id);
  const provider = await communityProviderService.getById(id);
  let effectiveCapacity = null;
  if (provider) {
    effectiveCapacity = await liquidityCapacityService.calculateEffectiveCapacity(id, provider.lockedCollateral, provider.collateralRatio);
  }
  return apiSuccess({ ...baseCapacity, effectiveCapacity });
}

export const GET = withErrorHandler(handleGet);
