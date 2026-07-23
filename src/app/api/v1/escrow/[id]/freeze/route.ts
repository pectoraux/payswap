/** POST /api/v1/escrow/:id/freeze */
import { NextRequest } from "next/server";
import { z } from "zod";
import { escrowService } from "@/lib/core/escrow/escrow-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ reason: z.string() });

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const escrow = await escrowService.freeze(id, input.reason);
  return apiSuccess(escrow);
}

export const POST = withErrorHandler(handlePost);
