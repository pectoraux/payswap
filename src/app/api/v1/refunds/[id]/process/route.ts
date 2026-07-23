/** POST /api/v1/refunds/:id/process */
import { NextRequest } from "next/server";
import { refundService } from "@/lib/core/refund/refund-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const result = await refundService.process(id);
  return apiSuccess(result);
}

export const POST = withErrorHandler(handlePost);
