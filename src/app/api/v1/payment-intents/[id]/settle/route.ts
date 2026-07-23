/** POST /api/v1/payment-intents/:id/settle — execute settlement */
import { NextRequest } from "next/server";
import { z } from "zod";
import { settlementEngine } from "@/lib/core/settlement/settlement-engine";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { CountryCode } from "@/lib/packages/shared";

const settleSchema = z.object({
  providerName: z.string().optional(),
  originCountry: z.nativeEnum(CountryCode).optional(),
  destinationCountry: z.nativeEnum(CountryCode).optional(),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(settleSchema, body);
  const settlement = await settlementEngine.execute({
    paymentIntentId: id,
    ...input,
  });
  return apiSuccess(settlement, 201);
}

export const POST = withErrorHandler(handlePost);
