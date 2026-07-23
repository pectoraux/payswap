/** POST /api/v1/webhooks/endpoints + GET list + DELETE */
import { NextRequest } from "next/server";
import { z } from "zod";
import { webhookService } from "@/lib/core/webhook-infrastructure/webhook-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({ developerId: z.string().optional(), organizationId: z.string().optional(), url: z.string().url(), events: z.array(z.string()).optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const developerId = searchParams.get("developerId") ?? undefined;
  const endpoints = await webhookService.listEndpoints(developerId);
  return apiSuccess(endpoints);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const endpoint = await webhookService.createEndpoint(input);
  return apiSuccess(endpoint, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
