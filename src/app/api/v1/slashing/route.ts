/** POST /api/v1/slashing + GET list + GET /:id */
import { NextRequest } from "next/server";
import { z } from "zod";
import { slashingService } from "@/lib/core/slashing/slashing-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";
import { SlashingAction } from "@/lib/packages/shared/m6";

const executeSchema = z.object({
  providerId: z.string(),
  escrowId: z.string().optional(),
  fraudIncidentId: z.string().optional(),
  action: z.nativeEnum(SlashingAction),
  slashPercentage: z.number().min(0).max(1).optional(),
  reason: z.string(),
  executedBy: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId") ?? undefined;
  const events = await slashingService.list({ providerId });
  return apiSuccess(events);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(executeSchema, body);
  const event = await slashingService.execute(input);
  return apiSuccess(event, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
