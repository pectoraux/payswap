import { NextRequest } from "next/server";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  if (!userId) throw new Error("userId required");
  await adoptionService.getOrCreateFinancialProfile(userId);
  const profile = await adoptionService.getFinancialProfile(userId);
  return apiSuccess(profile);
}

export const GET = withErrorHandler(handleGet);
