/** POST /api/v1/claims-governance/:id/approve */
import { NextRequest } from "next/server";
import { z } from "zod";
import { claimService } from "@/lib/core/claim/claim-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ decidedBy: z.string(), reason: z.string() });

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  await claimService.approve(id, input.decidedBy, input.reason);
  return apiSuccess({ approved: true });
}

export const POST = withErrorHandler(handlePost);
