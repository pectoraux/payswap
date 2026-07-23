/** POST /api/v1/deposits + GET list + POST /:id/confirm */
import { NextRequest } from "next/server";
import { z } from "zod";
import { depositService } from "@/lib/core/payment-rail/deposit-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  userId: z.string(),
  walletId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  country: z.string().min(2),
  paymentMethod: z.string().optional(),
  providerName: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

const confirmSchema = z.object({ providerReference: z.string() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const deposits = await depositService.list({ userId, status });
  return apiSuccess(deposits);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const deposit = await depositService.create(input);
  return apiSuccess(deposit, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
