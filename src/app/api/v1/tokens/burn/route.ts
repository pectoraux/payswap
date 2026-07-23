/** POST /api/v1/tokens/burn */
import { NextRequest } from "next/server";
import { z } from "zod";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const burnSchema = z.object({
  tokenCode: z.string(),
  amount: z.string(),
  sourceAddress: z.string(),
  network: z.string().optional(),
  withdrawalIntentId: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(burnSchema, body);
  const result = await blockchainService.burnOnChain(input);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
