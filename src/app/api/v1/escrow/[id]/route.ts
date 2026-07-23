/** GET /api/v1/escrow/:id */
import { NextRequest } from "next/server";
import { escrowService } from "@/lib/core/escrow/escrow-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const escrow = await escrowService.getById(id);
  if (!escrow) throw new NotFoundError("Escrow");
  return apiSuccess(escrow);
}

export const GET = withErrorHandler(handleGet);
