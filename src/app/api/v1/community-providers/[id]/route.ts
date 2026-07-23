/** GET /api/v1/community-providers/:id + PATCH (start verification / complete verification) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { communityProviderService } from "@/lib/core/community/community-provider-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const patchSchema = z.object({
  action: z.enum(["start_verification", "complete_verification", "suspend", "deactivate"]),
  verificationLevel: z.string().optional(),
  reason: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const provider = await communityProviderService.getById(id);
  if (!provider) throw new NotFoundError("CommunityProvider");
  return apiSuccess(provider);
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(patchSchema, body);
  let result;
  if (input.action === "start_verification") result = await communityProviderService.startVerification(id);
  else if (input.action === "complete_verification") result = await communityProviderService.completeVerification(id, input.verificationLevel ?? "BASIC");
  else if (input.action === "suspend") result = await communityProviderService.suspend(id, input.reason ?? "No reason");
  else result = await communityProviderService.deactivate(id);
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const PATCH = withErrorHandler(handlePatch);
