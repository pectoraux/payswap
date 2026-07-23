/** GET /api/v1/transactions — list all payment intents + settlements */
import { NextRequest } from "next/server";
import { paymentIntentService } from "@/lib/core/payment-intent/payment-intent-service";
import { settlementEngine } from "@/lib/core/settlement/settlement-engine";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? undefined;
  const [intents, settlements] = await Promise.all([
    paymentIntentService.list({ organizationId: ctx.organizationId, status: status as never }),
    settlementEngine.list(),
  ]);
  return apiSuccess({ intents, settlements });
}

export const GET = withErrorHandler(handleGet);
