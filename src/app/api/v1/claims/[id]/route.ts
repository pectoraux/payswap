/** GET /api/v1/claims/:id + POST /:id/pay + POST /:id/reject */
import { NextRequest } from "next/server";
import { z } from "zod";
import { compensationService } from "@/lib/core/compensation/compensation-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const rejectSchema = z.object({ reason: z.string() });

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const claim = await compensationService.getById(id);
  if (!claim) throw new NotFoundError("CompensationClaim");
  return apiSuccess(claim);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action") ?? "pay";
  if (action === "reject") {
    const body = await req.json().catch(() => ({}));
    const input = validate(rejectSchema, body);
    const result = await compensationService.rejectClaim(id, input.reason);
    return apiSuccess(result);
  }
  const result = await compensationService.payClaim(id);
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
