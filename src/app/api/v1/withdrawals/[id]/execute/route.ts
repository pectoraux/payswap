/** POST /api/v1/withdrawals/:id/execute */
import { NextRequest } from "next/server";
import { withdrawalService } from "@/lib/core/payment-rail/withdrawal-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const result = await withdrawalService.execute(id);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
