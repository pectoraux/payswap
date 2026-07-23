/** POST /api/v1/checkout/sessions/:id/pay */
import { NextRequest } from "next/server";
import { z } from "zod";
import { checkoutService } from "@/lib/core/checkout/checkout-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ paymentMethod: z.string(), providerName: z.string().optional() });

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await checkoutService.processPayment(id, input.paymentMethod, input.providerName);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
