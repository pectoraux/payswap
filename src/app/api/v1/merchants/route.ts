/**
 * Merchants API
 * GET  /api/v1/merchants  — list merchants
 * POST /api/v1/merchants  — onboard merchant
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { merchantService } from "@/lib/core/merchant/merchant-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { MerchantStatus } from "@/lib/packages/shared/m2";

const onboardSchema = z.object({
  organizationId: z.string().min(1),
  businessName: z.string().min(1).max(120),
  businessType: z.string().optional(),
  registrationNumber: z.string().optional(),
  taxId: z.string().optional(),
  country: z.string().min(2),
  settlementPreferences: z.record(z.string(), z.any()).optional(),
  fxPreferences: z.record(z.string(), z.any()).optional(),
  reservePreferences: z.record(z.string(), z.any()).optional(),
  webhookUrl: z.string().url().optional().or(z.literal("")),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") as MerchantStatus | null;
  const country = searchParams.get("country") ?? undefined;
  const merchants = await merchantService.list({ status: status ?? undefined, country });
  return apiSuccess(merchants);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(onboardSchema, body);
  const merchant = await merchantService.onboard(input);
  return apiSuccess(merchant, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
