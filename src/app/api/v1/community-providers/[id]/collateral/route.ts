/** POST /api/v1/community-providers/:id/collateral — lock collateral */
import { NextRequest } from "next/server";
import { z } from "zod";
import { communityProviderService } from "@/lib/core/community/community-provider-service";
import { getCollateralProvider } from "@/lib/core/collateral-provider/reserve-collateral-provider";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const lockSchema = z.object({
  amount: z.string(),
  currency: z.string().min(3),
  network: z.string().default("mock"),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(lockSchema, body);

  // Lock collateral via the provider (mock or future blockchain)
  const collateralProvider = getCollateralProvider(input.network);
  await collateralProvider.lockCollateral({ providerId: id, amount: input.amount, currency: input.currency });

  // Update the community provider's capacity
  const provider = await communityProviderService.lockCollateral(id, input.amount);
  return apiSuccess(provider);
}

export const POST = withErrorHandler(handlePost);
