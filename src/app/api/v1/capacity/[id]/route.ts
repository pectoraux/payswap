/** GET /api/v1/capacity/:id — alias for community provider capacity */
import { NextRequest } from "next/server";
import { communityProviderService } from "@/lib/core/community/community-provider-service";
import { liquidityCapacityService } from "@/lib/core/community/liquidity-capacity-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const provider = await communityProviderService.getById(id);
  if (!provider) throw new NotFoundError("CommunityProvider");
  const baseCapacity = await communityProviderService.getCapacity(id);
  const effective = await liquidityCapacityService.calculateEffectiveCapacity(id, provider.lockedCollateral, provider.collateralRatio);
  return apiSuccess({ provider, ...baseCapacity, effectiveCapacity: effective });
}

export const GET = withErrorHandler(handleGet);
