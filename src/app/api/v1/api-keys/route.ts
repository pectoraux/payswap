/**
 * API Keys — Stripe-style key management.
 * GET  /api/v1/api-keys  — list keys for authenticated org (mask full key)
 * POST /api/v1/api-keys  — create new key (returns full key ONCE)
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { auditService } from "@/lib/core/audit/audit-service";
import { generateApiKey } from "@/lib/packages/security";
import { getEventBus, PaySwapEvents } from "@/lib/core/events/event-bus";
import {
  apiSuccess,
  withErrorHandler,
  validate,
  AuthenticationError,
} from "@/lib/core/api-helpers";
import { ApiKeyEnvironment } from "@/lib/packages/shared";

const createKeySchema = z.object({
  environment: z.nativeEnum(ApiKeyEnvironment).default(ApiKeyEnvironment.TEST),
  name: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const keys = await db.apiKey.findMany({
    where: { organizationId: ctx.organizationId, revokedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      prefix: true,
      environment: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return apiSuccess(keys);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const body = await req.json().catch(() => ({}));
  const input = validate(createKeySchema, body);

  const generated = generateApiKey(input.environment);

  const apiKey = await db.apiKey.create({
    data: {
      organizationId: ctx.organizationId,
      keyHash: generated.keyHash,
      prefix: generated.prefix,
      environment: input.environment,
    },
  });

  await auditService.log({
    organizationId: ctx.organizationId,
    action: "api_key.created",
    resource: "api_key",
    metadata: { keyId: apiKey.id, prefix: generated.prefix, environment: input.environment },
  });

  const bus = getEventBus();
  await bus.publish(PaySwapEvents.API_KEY_CREATED, {
    keyId: apiKey.id,
    organizationId: ctx.organizationId,
    environment: input.environment,
  });

  // Return full key ONCE
  return apiSuccess(
    {
      id: apiKey.id,
      prefix: generated.prefix,
      environment: input.environment,
      key: generated.fullKey,
      createdAt: apiKey.createdAt,
    },
    201
  );
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
