/**
 * GET /api/v1/intents/:id — fetch a single intent
 */
import { NextRequest } from "next/server";
import { intentService } from "@/lib/core/intents/intent-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import {
  apiSuccess,
  apiError,
  withErrorHandler,
  AuthenticationError,
  NotFoundError,
} from "@/lib/core/api-helpers";

async function handleGet(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();

  const { id } = await params;
  const intent = await intentService.getById(id);
  if (!intent) throw new NotFoundError("Intent");

  // Scope by organization
  if (intent.organizationId && intent.organizationId !== ctx.organizationId) {
    throw new NotFoundError("Intent");
  }

  return apiSuccess(intent);
}

export const GET = withErrorHandler(handleGet);
