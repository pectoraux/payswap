/** POST /api/v1/network/community/apply */
import { NextRequest } from "next/server";
import { z } from "zod";
import { networkMarketplaceService } from "@/lib/core/marketplace/network-marketplace-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const applySchema = z.object({
  country: z.string().min(2),
  communityName: z.string().min(1),
  operatingRegion: z.string().min(1),
  organizationId: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(applySchema, body);
  const result = await networkMarketplaceService.applyCommunity(input);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
