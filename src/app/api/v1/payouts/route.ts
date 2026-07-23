/** POST /api/v1/payouts — send payout via execution provider */
import { NextRequest } from "next/server";
import { z } from "zod";
import { walletService } from "@/lib/core/wallet/wallet-service";
import { paymentIntentService } from "@/lib/core/payment-intent/payment-intent-service";
import { settlementEngine } from "@/lib/core/settlement/settlement-engine";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { PaymentIntentType } from "@/lib/packages/shared/m4";

const payoutSchema = z.object({
  senderWalletId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  recipient: z.string(),
  recipientType: z.enum(["bank_account", "mobile_money", "wallet"]).default("wallet"),
  providerName: z.string().default("paystack"),
  idempotencyKey: z.string().optional(),
  description: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(payoutSchema, body);

  // Create withdrawal intent
  const intent = await paymentIntentService.create({
    type: PaymentIntentType.WITHDRAWAL,
    senderWalletId: input.senderWalletId,
    amount: input.amount,
    currency: input.currency,
    idempotencyKey: input.idempotencyKey,
    metadata: { recipient: input.recipient, recipientType: input.recipientType, description: input.description, providerName: input.providerName },
    organizationId: ctx.organizationId,
  });

  // Execute settlement (locks reserve, debits wallet, calls provider)
  const settlement = await settlementEngine.execute({
    paymentIntentId: intent.id,
    providerName: input.providerName,
  });

  return apiSuccess({ intent, settlement }, 201);
}

export const POST = withErrorHandler(handlePost);
