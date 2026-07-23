/** GET /api/v1/appeals/:id + PATCH /:id (review/approve/reject) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { appealService } from "@/lib/core/appeal/appeal-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const patchSchema = z.object({
  action: z.enum(["review", "approve", "reject"]),
  reviewedBy: z.string().optional(),
  reviewNotes: z.string().optional(),
  resolution: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const appeal = await appealService.getById(id);
  if (!appeal) throw new NotFoundError("Appeal");
  return apiSuccess(appeal);
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(patchSchema, body);
  let result;
  if (input.action === "review") result = await appealService.review(id, input.reviewedBy ?? "admin");
  else if (input.action === "approve") result = await appealService.approve(id, input.reviewNotes ?? "", input.resolution ?? "");
  else result = await appealService.reject(id, input.reviewNotes ?? "");
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const PATCH = withErrorHandler(handlePatch);
