/** POST /api/v1/claims + GET list + GET /:id + POST /:id/pay + POST /:id/reject */
import { NextRequest } from "next/server";
import { z } from "zod";
import { compensationService } from "@/lib/core/compensation/compensation-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";
import { ClaimStatus } from "@/lib/packages/shared/m6";

const createSchema = z.object({
  fraudIncidentId: z.string().optional(),
  providerId: z.string(),
  affectedUserId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId") ?? undefined;
  const status = searchParams.get("status") as ClaimStatus | null;
  const claims = await compensationService.list({ providerId, status: status ?? undefined });
  return apiSuccess(claims);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const claim = await compensationService.createClaim(input);
  return apiSuccess(claim, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
