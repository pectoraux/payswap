/** GET /api/v1/payment-links/:id */
import { NextRequest } from "next/server";
import { checkoutService } from "@/lib/core/checkout/checkout-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const link = await checkoutService.getPaymentLink(id);
  if (!link) throw new NotFoundError("PaymentLink");
  return apiSuccess(link);
}

export const GET = withErrorHandler(handleGet);
