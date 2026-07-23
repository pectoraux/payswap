/** POST /api/v1/tokens/mint + POST /api/v1/tokens/burn */
import { NextRequest } from "next/server";
import { z } from "zod";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const mintSchema = z.object({
  tokenCode: z.string(),
  amount: z.string(),
  recipientAddress: z.string(),
  network: z.string().optional(),
  depositIntentId: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(mintSchema, body);
  const result = await blockchainService.mintOnChain(input);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
