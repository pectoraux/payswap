/** GET /api/v1/guarantees/:id */
import { NextRequest } from "next/server";
import { guaranteeService } from "@/lib/core/guarantee/guarantee-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const g = await guaranteeService.getById(id);
  if (!g) throw new NotFoundError("Guarantee");
  return apiSuccess(g);
}

export const GET = withErrorHandler(handleGet);
