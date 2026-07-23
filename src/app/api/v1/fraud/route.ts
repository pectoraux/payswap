/** POST /api/v1/fraud + GET list + GET /:id + POST /:id/confirm + POST /:id/resolve + GET /:id/evidence */
import { NextRequest } from "next/server";
import { z } from "zod";
import { fraudDetectionService } from "@/lib/core/fraud/fraud-detection-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";
import { FraudType, FraudSeverity } from "@/lib/packages/shared/m6";

const reportSchema = z.object({
  providerId: z.string(),
  fraudType: z.nativeEnum(FraudType),
  severity: z.nativeEnum(FraudSeverity).optional(),
  confidence: z.number().min(0).max(1).optional(),
  description: z.string(),
  affectedUsers: z.number().optional(),
  estimatedLoss: z.string().optional(),
  recommendedAction: z.string().optional(),
  detectedBy: z.string().optional(),
  evidence: z.array(z.object({ type: z.string(), description: z.string(), data: z.record(z.string(), z.any()).optional() })).optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const providerId = searchParams.get("providerId") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const incidents = await fraudDetectionService.list({ providerId, status });
  return apiSuccess(incidents);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(reportSchema, body);
  const incident = await fraudDetectionService.report(input);
  return apiSuccess(incident, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
