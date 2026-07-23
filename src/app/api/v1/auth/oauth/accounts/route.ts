import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const linkSchema = z.object({
  identityId: z.string().min(1).optional(),
  provider: z.string().min(1),
  providerAccountId: z.string().min(1),
  email: z.string().email().optional().or(z.literal("")),
  name: z.string().optional(),
  avatar: z.string().url().optional().or(z.literal("")),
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
  const accounts = await iamService.listOAuthAccounts(identityId);
  return apiSuccess(accounts);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(linkSchema, body);
  // Use authenticated identity if identityId not provided in body
  let identityId = input.identityId;
  if (!identityId) {
    identityId = (await resolveIdentityId(req)) ?? undefined;
  }
  if (!identityId) return apiError("AUTHENTICATION_ERROR", "Authentication required", 401);
  const id = await iamService.linkOAuthAccount({
    identityId,
    provider: input.provider,
    providerAccountId: input.providerAccountId,
    email: input.email || undefined,
    name: input.name,
    avatar: input.avatar || undefined,
  });
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
