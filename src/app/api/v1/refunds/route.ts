/** POST /api/v1/refunds + GET list + POST /:id/process */
import { NextRequest } from "next/server";
import { z } from "zod";
import { refundService } from "@/lib/core/refund/refund-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  paymentIntentId: z.string().optional(),
  checkoutSessionId: z.string().optional(),
  merchantId: z.string().optional(),
  amount: z.string(),
  currency: z.string().min(3),
  reason: z.string().optional(),
  providerName: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const merchantId = searchParams.get("merchantId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const refunds = await refundService.list({ merchantId, status });
  return apiSuccess(refunds);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const refund = await refundService.create(input);
  return apiSuccess(refund, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
