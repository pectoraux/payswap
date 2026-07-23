/** GET /api/v1/checkout/sessions/:id + POST /:id/pay */
import { NextRequest } from "next/server";
import { z } from "zod";
import { checkoutService } from "@/lib/core/checkout/checkout-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const paySchema = z.object({
  paymentMethod: z.string(),
  providerName: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const session = await checkoutService.getSession(id);
  if (!session) throw new NotFoundError("CheckoutSession");
  return apiSuccess(session);
}

export const GET = withErrorHandler(handleGet);
