/** GET /api/v1/developers/:id */
import { NextRequest } from "next/server";
import { developerService } from "@/lib/core/developer/developer-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const account = await developerService.getAccount(id);
  if (!account) throw new NotFoundError("DeveloperAccount");
  return apiSuccess(account);
}

export const GET = withErrorHandler(handleGet);
