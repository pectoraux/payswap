import { NextRequest } from "next/server";
import { z } from "zod";
import { adoptionService } from "@/lib/core/adoption/adoption-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({ userId: z.string(), optimizeFor: z.string().optional(), autoChooseMethod: z.boolean().optional(), autoChooseCurrency: z.boolean().optional(), preferredCountries: z.array(z.string()).optional(), excludedCountries: z.array(z.string()).optional() });

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  if (!userId) throw new Error("userId required");
  const pref = await adoptionService.getPaymentPreference(userId);
  return apiSuccess(pref);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  await adoptionService.setPaymentPreference(input.userId, input);
  return apiSuccess({ updated: true });
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
