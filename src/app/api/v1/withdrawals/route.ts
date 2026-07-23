/** POST /api/v1/withdrawals + GET list + POST /:id/execute */
import { NextRequest } from "next/server";
import { z } from "zod";
import { withdrawalService } from "@/lib/core/payment-rail/withdrawal-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  userId: z.string(),
  walletId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  country: z.string().min(2),
  payoutMethod: z.string(),
  recipientAccount: z.string(),
  recipientName: z.string().optional(),
  providerName: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const withdrawals = await withdrawalService.list({ userId, status });
  return apiSuccess(withdrawals);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const withdrawal = await withdrawalService.create(input);
  return apiSuccess(withdrawal, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
