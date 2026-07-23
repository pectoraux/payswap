/** POST /api/v1/escrow/:id/release */
import { NextRequest } from "next/server";
import { escrowService } from "@/lib/core/escrow/escrow-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const escrow = await escrowService.release(id);
  return apiSuccess(escrow);
}

export const POST = withErrorHandler(handlePost);
