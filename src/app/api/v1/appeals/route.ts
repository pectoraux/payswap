/** POST /api/v1/appeals + GET list + GET /:id + PATCH /:id (review/approve/reject) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { appealService } from "@/lib/core/appeal/appeal-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";
import { AppealStatus } from "@/lib/packages/shared/m6";

const openSchema = z.object({
  providerId: z.string(),
  slashingEventId: z.string().optional(),
  escrowId: z.string().optional(),
  reason: z.string(),
  evidence: z.record(z.string(), z.any()).optional(),
});

const patchSchema = z.object({
  action: z.enum(["review", "approve", "reject"]),
  reviewedBy: z.string().optional(),
  reviewNotes: z.string().optional(),
  resolution: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId") ?? undefined;
  const status = searchParams.get("status") as AppealStatus | null;
  const appeals = await appealService.list({ providerId, status: status ?? undefined });
  return apiSuccess(appeals);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(openSchema, body);
  const appeal = await appealService.open(input);
  return apiSuccess(appeal, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
