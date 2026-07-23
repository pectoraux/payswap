/** POST /api/v1/blockchain/settlements — create blockchain settlement */
import { NextRequest } from "next/server";
import { z } from "zod";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({
  from: z.string(),
  to: z.string(),
  assetCode: z.string(),
  amount: z.string(),
  network: z.string().optional(),
  paymentIntentId: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await blockchainService.createSettlement(input);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
