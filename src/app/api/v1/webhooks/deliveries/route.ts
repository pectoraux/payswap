/** GET /api/v1/webhooks/deliveries */
import { NextRequest } from "next/server";
import { webhookService } from "@/lib/core/webhook-infrastructure/webhook-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const endpointId = searchParams.get("endpointId") ?? undefined;
  const deliveries = await webhookService.listDeliveries(endpointId);
  return apiSuccess(deliveries);
}

export const GET = withErrorHandler(handleGet);
