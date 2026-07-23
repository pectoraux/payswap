/**
 * POST /api/v1/liquidity-providers/:id/verify
 * Runs a liquidity verification using a mock provider.
 */
import { NextRequest } from "next/server";
import { z } from "zod";
import { liquidityVerificationService, listVerificationProviders } from "@/lib/core/verification/verification-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { VerificationType } from "@/lib/packages/shared/m2";

const verifySchema = z.object({
  providerName: z.string().optional(), // defaults to first registered
  verificationType: z.nativeEnum(VerificationType),
  currency: z.string().default("USD"),
  amount: z.string().optional(),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(verifySchema, body);
  const providerName = input.providerName ?? listVerificationProviders()[0];
  const result = await liquidityVerificationService.verify(id, providerName, input.verificationType, input.currency, input.amount);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
