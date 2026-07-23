/**
 * GET  /api/v1/merchants/:id
 * PATCH /api/v1/merchants/:id (verify / suspend / update preferences)
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { merchantService } from "@/lib/core/merchant/merchant-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";
import { MerchantVerificationLevel } from "@/lib/packages/shared/m2";

const patchSchema = z.object({
  action: z.enum(["verify", "suspend", "update_preferences"]),
  verificationLevel: z.nativeEnum(MerchantVerificationLevel).optional(),
  reason: z.string().optional(),
  settlement: z.record(z.string(), z.any()).optional(),
  fx: z.record(z.string(), z.any()).optional(),
  reserve: z.record(z.string(), z.any()).optional(),
  webhookUrl: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const merchant = await merchantService.getById(id);
  if (!merchant) throw new NotFoundError("Merchant");
  return apiSuccess(merchant);
}

async function handlePatch(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(patchSchema, body);

  let merchant;
  if (input.action === "verify") {
    merchant = await merchantService.verify(id, input.verificationLevel ?? MerchantVerificationLevel.BASIC);
  } else if (input.action === "suspend") {
    merchant = await merchantService.suspend(id, input.reason ?? "No reason provided");
  } else {
    merchant = await merchantService.updatePreferences(id, {
      settlement: input.settlement,
      fx: input.fx,
      reserve: input.reserve,
      webhookUrl: input.webhookUrl,
    });
  }
  return apiSuccess(merchant);
}

export const GET = withErrorHandler(handleGet);
export const PATCH = withErrorHandler(handlePatch);
