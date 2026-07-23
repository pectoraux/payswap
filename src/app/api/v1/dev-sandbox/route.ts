/** POST /api/v1/sandbox/simulate + GET stats */
import { NextRequest } from "next/server";
import { z } from "zod";
import { sandboxService } from "@/lib/core/sandbox/sandbox-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const simulateSchema = z.object({
  action: z.enum(["payment", "failure", "replay_webhook"]),
  merchantId: z.string().optional(),
  amount: z.string().optional(),
  currency: z.string().optional(),
  country: z.string().optional(),
  failureReason: z.string().optional(),
  eventId: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const stats = await sandboxService.getStats();
  return apiSuccess(stats);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(simulateSchema, body);
  let result;
  if (input.action === "payment") {
    result = await sandboxService.simulatePayment({ merchantId: input.merchantId!, amount: input.amount!, currency: input.currency!, country: input.country! });
  } else if (input.action === "failure") {
    result = await sandboxService.simulateFailure({ merchantId: input.merchantId!, amount: input.amount!, currency: input.currency!, failureReason: input.failureReason });
  } else if (input.action === "replay_webhook") {
    result = await sandboxService.replayWebhook(input.eventId!);
  }
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
