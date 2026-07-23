/**
 * Intents API — foundation for all financial actions.
 * POST /api/v1/intents        — create intent
 * GET  /api/v1/intents        — list intents (requires API key)
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { intentService } from "@/lib/core/intents/intent-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import {
  apiSuccess,
  apiError,
  withErrorHandler,
  validate,
  AuthenticationError,
} from "@/lib/core/api-helpers";
import { IntentType } from "@/lib/packages/shared";

const createIntentSchema = z.object({
  type: z.nativeEnum(IntentType),
  metadata: z.record(z.string(), z.any()).optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const body = await req.json().catch(() => null);
  const input = validate(createIntentSchema, body);

  const intent = await intentService.create({
    type: input.type,
    organizationId: ctx.organizationId,
    metadata: input.metadata,
  });

  return apiSuccess(intent, 201);
}

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const { searchParams } = new URL(req.url);
  const limit = searchParams.get("limit")
    ? Number(searchParams.get("limit"))
    : undefined;

  const intents = await intentService.list({
    organizationId: ctx.organizationId,
    limit,
  });

  return apiSuccess(intents);
}

export const POST = withErrorHandler(handlePost);
export const GET = withErrorHandler(handleGet);
