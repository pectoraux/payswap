/** POST /api/v1/payment-links + GET list + GET /:id */
import { NextRequest } from "next/server";
import { z } from "zod";
import { checkoutService } from "@/lib/core/checkout/checkout-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  merchantId: z.string(),
  organizationId: z.string().optional(),
  name: z.string(),
  amount: z.string(),
  currency: z.string().min(3),
  country: z.string().min(2),
  description: z.string().optional(),
  successUrl: z.string().url().optional().or(z.literal("")),
  cancelUrl: z.string().url().optional().or(z.literal("")),
  allowedMethods: z.array(z.string()).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const merchantId = searchParams.get("merchantId") ?? undefined;
  const links = await checkoutService.listPaymentLinks(merchantId);
  return apiSuccess(links);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const link = await checkoutService.createPaymentLink(input);
  return apiSuccess(link, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
