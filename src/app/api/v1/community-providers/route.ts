/** POST /api/v1/community-providers + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { communityProviderService } from "@/lib/core/community/community-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { CommunityProviderType } from "@/lib/packages/shared/m5";

const applySchema = z.object({
  organizationId: z.string().optional(),
  country: z.string().min(2),
  communityName: z.string().min(1),
  operatingRegion: z.string().min(1),
  providerType: z.nativeEnum(CommunityProviderType).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const country = searchParams.get("country") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const providers = await communityProviderService.list({ country, status: status as never });
  return apiSuccess(providers);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(applySchema, body);
  const provider = await communityProviderService.apply(input);
  return apiSuccess(provider, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
