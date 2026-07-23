/** GET /api/v1/fraud/:id + PATCH (confirm/resolve) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { fraudDetectionService } from "@/lib/core/fraud/fraud-detection-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

const patchSchema = z.object({ action: z.enum(["confirm", "resolve"]) });

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const incident = await fraudDetectionService.getById(id);
  if (!incident) throw new NotFoundError("FraudIncident");
  return apiSuccess(incident);
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(patchSchema, body);
  const result = input.action === "confirm" ? await fraudDetectionService.confirm(id) : await fraudDetectionService.resolve(id);
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const PATCH = withErrorHandler(handlePatch);
