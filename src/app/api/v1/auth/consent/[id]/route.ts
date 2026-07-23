import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const grantSchema = z.object({
  identityId: z.string().min(1).optional(),
  ipAddress: z.string().optional(),
  userAgent: z.string().optional(),
});

async function handleGet(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const consent = await iamService.getConsent(id);
  if (!consent) return apiError("NOT_FOUND", "Consent not found", 404);
  return apiSuccess(consent);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(grantSchema, body);
  if (!input.identityId) return apiError("VALIDATION_ERROR", "identityId is required", 422);
  await iamService.grantConsent(id, input.identityId, input.ipAddress, input.userAgent);
  return apiSuccess({ granted: true });
}

async function handleDelete(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await iamService.revokeConsent(id);
  return apiSuccess({ revoked: true });
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
export const DELETE = withErrorHandler(handleDelete);
