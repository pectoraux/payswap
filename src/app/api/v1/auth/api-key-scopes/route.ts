import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const grantSchema = z.object({
  apiKeyId: z.string().min(1),
  scope: z.string().min(1),
  grantedBy: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const apiKeyId = searchParams.get("apiKeyId");
  if (!apiKeyId) return apiError("VALIDATION_ERROR", "apiKeyId query param is required", 422);
  const scopes = await iamService.listApiKeyScopes(apiKeyId);
  return apiSuccess(scopes);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(grantSchema, body);
  await iamService.grantApiKeyScope(input.apiKeyId, input.scope, input.grantedBy);
  return apiSuccess({ granted: true });
}

async function handleDelete(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const apiKeyId = searchParams.get("apiKeyId");
  const scope = searchParams.get("scope");
  if (!apiKeyId || !scope) {
    return apiError("VALIDATION_ERROR", "apiKeyId and scope query params are required", 422);
  }
  await iamService.revokeApiKeyScope(apiKeyId, scope);
  return apiSuccess({ revoked: true });
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
export const DELETE = withErrorHandler(handleDelete);
