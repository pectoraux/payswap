/**
 * Payment Intents API — Stripe-like
 * POST /api/v1/payment-intents  — create
 * GET  /api/v1/payment-intents  — list
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { paymentIntentService } from "@/lib/core/payment-intent/payment-intent-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { PaymentIntentType } from "@/lib/packages/shared/m4";

const createSchema = z.object({
  type: z.nativeEnum(PaymentIntentType),
  senderWalletId: z.string().optional(),
  recipientWalletId: z.string().optional(),
  merchantId: z.string().optional(),
  amount: z.string(),
  currency: z.string().min(3),
  destinationCurrency: z.string().optional(),
  destinationAmount: z.string().optional(),
  fxRate: z.string().optional(),
  idempotencyKey: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? undefined;
  const type = searchParams.get("type") ?? undefined;
  const intents = await paymentIntentService.list({
    organizationId: ctx.organizationId,
    status: status as never,
    type: type as never,
  });
  return apiSuccess(intents);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const intent = await paymentIntentService.create({
    ...input,
    organizationId: ctx.organizationId,
  });
  return apiSuccess(intent, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
