import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const addSchema = z.object({
  fromIdentityId: z.string().min(1),
  type: z.string().min(1),
  toIdentityId: z.string().optional(),
  resourceType: z.string().optional(),
  resourceId: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
  source: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const identityId = searchParams.get("identityId");
  const directionParam = searchParams.get("direction");
  if (!identityId) return apiError("VALIDATION_ERROR", "identityId query param is required", 422);
  const direction = (directionParam === "outgoing" || directionParam === "incoming")
    ? directionParam
    : "both";
  const relationships = await iamService.getRelationships(identityId, direction);
  return apiSuccess(relationships);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(addSchema, body);
  const id = await iamService.addRelationship({
    fromIdentityId: input.fromIdentityId,
    type: input.type,
    toIdentityId: input.toIdentityId,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    metadata: input.metadata,
    source: input.source,
  });
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
