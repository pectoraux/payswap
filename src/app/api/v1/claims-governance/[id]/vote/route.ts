/** POST /api/v1/claims-governance/:id/vote + POST /:id/approve + POST /:id/reject + POST /:id/evidence */
import { NextRequest } from "next/server";
import { z } from "zod";
import { claimService } from "@/lib/core/claim/claim-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const voteSchema = z.object({
  voterId: z.string(),
  voterType: z.enum(["COMMUNITY_PROVIDER", "PAYSWAP_OPERATOR", "MERCHANT", "LIQUIDITY_PROVIDER"]),
  vote: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().optional(),
});

const decisionSchema = z.object({
  decidedBy: z.string(),
  reason: z.string(),
});

const evidenceSchema = z.object({
  submittedBy: z.string(),
  type: z.string(),
  description: z.string(),
  metadata: z.record(z.string(), z.any()).optional(),
});

async function handleVote(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(voteSchema, body);
  const result = await claimService.vote({ claimId: id, ...input });
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handleVote);
