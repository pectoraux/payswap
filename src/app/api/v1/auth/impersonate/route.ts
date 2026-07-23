import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const startSchema = z.object({
  impersonatorIdentityId: z.string().min(1),
  targetIdentityId: z.string().min(1),
  readOnly: z.boolean().optional(),
  durationMinutes: z.number().int().positive(),
  reason: z.string().min(1),
  approvedBy: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const filters: {
    impersonatorIdentityId?: string;
    targetIdentityId?: string;
    status?: string;
  } = {};
  const impersonator = searchParams.get("impersonatorIdentityId");
  const target = searchParams.get("targetIdentityId");
  const status = searchParams.get("status");
  if (impersonator) filters.impersonatorIdentityId = impersonator;
  if (target) filters.targetIdentityId = target;
  if (status) filters.status = status;
  const sessions = await iamService.listImpersonations(filters);
  return apiSuccess(sessions);
}

async function handlePost(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const input = validate(startSchema, body);
  const result = await iamService.startImpersonation({
    impersonatorIdentityId: input.impersonatorIdentityId,
    targetIdentityId: input.targetIdentityId,
    readOnly: input.readOnly,
    durationMinutes: input.durationMinutes,
    reason: input.reason,
    approvedBy: input.approvedBy,
  });
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
