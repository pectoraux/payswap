/** POST /api/v1/guarantees/:id/settle + POST /api/v1/guarantees/:id/claimable */
import { NextRequest } from "next/server";
import { z } from "zod";
import { guaranteeService } from "@/lib/core/guarantee/guarantee-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const claimableSchema = z.object({ fraudIncidentId: z.string() });

async function handleSettle(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const g = await guaranteeService.settle(id);
  return apiSuccess(g);
}

async function handleClaimable(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(claimableSchema, body);
  const g = await guaranteeService.makeClaimable(id, input.fraudIncidentId);
  return apiSuccess(g);
}

export { handleSettle as POST, handleClaimable as PATCH };
