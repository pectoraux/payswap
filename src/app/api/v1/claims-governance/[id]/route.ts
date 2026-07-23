/** GET /api/v1/claims-governance/:id */
import { NextRequest } from "next/server";
import { claimService } from "@/lib/core/claim/claim-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const claim = await claimService.getById(id);
  if (!claim) throw new NotFoundError("Claim");
  return apiSuccess(claim);
}

export const GET = withErrorHandler(handleGet);
