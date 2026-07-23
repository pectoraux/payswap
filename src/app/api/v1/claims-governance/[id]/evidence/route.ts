/** GET /api/v1/claims-governance/:id/evidence + POST */
import { NextRequest } from "next/server";
import { z } from "zod";
import { claimService } from "@/lib/core/claim/claim-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const evidenceSchema = z.object({
  submittedBy: z.string(),
  type: z.string(),
  description: z.string(),
  metadata: z.record(z.string(), z.any()).optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const evidence = await claimService.getEvidence(id);
  return apiSuccess(evidence);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(evidenceSchema, body);
  const evidence = await claimService.addEvidence(id, input.submittedBy, { type: input.type, description: input.description, metadata: input.metadata });
  return apiSuccess(evidence, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
