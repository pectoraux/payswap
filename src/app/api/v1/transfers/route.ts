/** POST /api/v1/transfers — internal wallet-to-wallet transfer */
import { NextRequest } from "next/server";
import { z } from "zod";
import { walletService } from "@/lib/core/wallet/wallet-service";
import { paymentIntentService } from "@/lib/core/payment-intent/payment-intent-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { PaymentIntentType } from "@/lib/packages/shared/m4";

const transferSchema = z.object({
  senderWalletId: z.string(),
  recipientWalletId: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  idempotencyKey: z.string().optional(),
  description: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(transferSchema, body);

  const reference = `transfer_${input.idempotencyKey ?? Date.now()}`;

  // Create a payment intent for the transfer
  const intent = await paymentIntentService.create({
    type: PaymentIntentType.TRANSFER,
    senderWalletId: input.senderWalletId,
    recipientWalletId: input.recipientWalletId,
    amount: input.amount,
    currency: input.currency,
    idempotencyKey: input.idempotencyKey,
    metadata: { description: input.description ?? "Transfer" },
    organizationId: ctx.organizationId,
  });

  // Execute the transfer immediately (internal)
  await walletService.debit({
    walletId: input.senderWalletId,
    currency: input.currency,
    amount: input.amount,
    description: input.description ?? "Transfer",
    reference,
    destinationWalletId: input.recipientWalletId,
  });

  await walletService.credit({
    walletId: input.recipientWalletId,
    currency: input.currency,
    amount: input.amount,
    description: input.description ?? "Transfer received",
    reference,
    sourceWalletId: input.senderWalletId,
  });

  // Mark intent completed
  const completed = await paymentIntentService.transition(intent.id, "COMPLETED" as never);

  return apiSuccess(completed, 201);
}

export const POST = withErrorHandler(handlePost);
