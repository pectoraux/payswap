import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const registerSchema = z.object({
  identityId: z.string().min(1).optional(),
  credentialId: z.string().min(1),
  publicKey: z.string().min(1),
  deviceType: z.string().optional(),
  platform: z.string().optional(),
  name: z.string().optional(),
});

async function resolveIdentityId(req: NextRequest): Promise<string | null> {
  const auth = req.headers.get("authorization");
  if (auth) {
    const token = auth.replace("Bearer ", "");
    const session = await iamService.getSession(token);
    if (session) return session.identityId;
  }
  const { searchParams } = new URL(req.url);
  return searchParams.get("identityId");
}

async function handleGet(req: NextRequest) {
  const identityId = await resolveIdentityId(req);
  if (!identityId) return apiError("AUTHENTICATION_ERROR", "Authentication required", 401);
  const passkeys = await iamService.listPasskeys(identityId);
  return apiSuccess(passkeys);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(registerSchema, body);
  let identityId = input.identityId;
  if (!identityId) {
    identityId = (await resolveIdentityId(req)) ?? undefined;
  }
  if (!identityId) return apiError("AUTHENTICATION_ERROR", "Authentication required", 401);
  const id = await iamService.registerPasskey({
    identityId,
    credentialId: input.credentialId,
    publicKey: input.publicKey,
    deviceType: input.deviceType,
    platform: input.platform,
    name: input.name,
  });
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
