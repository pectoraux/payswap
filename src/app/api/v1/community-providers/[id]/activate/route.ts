/** POST /api/v1/community-providers/:id/activate */
import { NextRequest } from "next/server";
import { communityProviderService } from "@/lib/core/community/community-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const provider = await communityProviderService.activate(id);
  return apiSuccess(provider);
}

export const POST = withErrorHandler(handlePost);
