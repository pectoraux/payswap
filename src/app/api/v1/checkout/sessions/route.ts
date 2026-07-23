/** POST /api/v1/checkout/sessions + GET list */
import { NextRequest } from "next/server";
import { z } from "zod";
import { checkoutService } from "@/lib/core/checkout/checkout-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  merchantId: z.string(),
  organizationId: z.string().optional(),
  amount: z.string(),
  currency: z.string().min(3),
  country: z.string().min(2),
  description: z.string().optional(),
  customerEmail: z.string().email().optional().or(z.literal("")),
  customerReference: z.string().optional(),
  allowedMethods: z.array(z.string()).optional(),
  successUrl: z.string().url().optional().or(z.literal("")),
  cancelUrl: z.string().url().optional().or(z.literal("")),
  idempotencyKey: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const merchantId = searchParams.get("merchantId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const sessions = await checkoutService.listSessions({ merchantId, status });
  return apiSuccess(sessions);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const session = await checkoutService.createSession(input);
  return apiSuccess(session, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
