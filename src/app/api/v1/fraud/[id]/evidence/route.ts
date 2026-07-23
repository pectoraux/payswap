/** GET /api/v1/fraud/:id/evidence + POST (add evidence) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { fraudDetectionService } from "@/lib/core/fraud/fraud-detection-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const evidenceSchema = z.object({
  type: z.string(),
  description: z.string(),
  data: z.record(z.string(), z.any()).optional(),
  submittedBy: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const evidence = await fraudDetectionService.getEvidence(id);
  return apiSuccess(evidence);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(evidenceSchema, body);
  await fraudDetectionService.addEvidence(id, input);
  return apiSuccess({ added: true }, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
