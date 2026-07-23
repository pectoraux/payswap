/** GET /api/v1/payment-intents/:id */
import { NextRequest } from "next/server";
import { paymentIntentService } from "@/lib/core/payment-intent/payment-intent-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const intent = await paymentIntentService.getById(id);
  if (!intent) throw new NotFoundError("PaymentIntent");
  return apiSuccess(intent);
}

export const GET = withErrorHandler(handleGet);
