import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate, apiError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  granterIdentityId: z.string().min(1),
  delegateeIdentityId: z.string().min(1),
  organizationId: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  maxDepth: z.number().int().positive().optional(),
  expiresAt: z.string().datetime().optional(),
  reason: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const identityId = searchParams.get("identityId");
  if (!identityId) return apiError("VALIDATION_ERROR", "identityId query param is required", 422);
  const delegations = await iamService.listDelegations(identityId);
  return apiSuccess(delegations);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : undefined;
  const id = await iamService.createDelegation({
    granterIdentityId: input.granterIdentityId,
    delegateeIdentityId: input.delegateeIdentityId,
    organizationId: input.organizationId,
    scopes: input.scopes,
    maxDepth: input.maxDepth,
    expiresAt,
    reason: input.reason,
  });
  return apiSuccess({ id }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
