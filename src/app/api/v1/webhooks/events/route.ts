/** GET /api/v1/webhooks/events + POST (publish) + POST process */
import { NextRequest } from "next/server";
import { z } from "zod";
import { webhookService } from "@/lib/core/webhook-infrastructure/webhook-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const publishSchema = z.object({ eventType: z.string(), payload: z.record(z.string(), z.any()), sourceType: z.string(), sourceId: z.string().optional(), developerId: z.string().optional(), organizationId: z.string().optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) { const s = await webhookService.getStats(); return apiSuccess(s); }
  const eventType = searchParams.get("eventType") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const events = await webhookService.listEvents({ eventType, status });
  return apiSuccess(events);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const { searchParams } = new URL(req.url);
  if (searchParams.get("action") === "process") {
    const result = await webhookService.processDeliveries();
    return apiSuccess(result);
  }
  const input = validate(publishSchema, body);
  const result = await webhookService.publishEvent(input);
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
