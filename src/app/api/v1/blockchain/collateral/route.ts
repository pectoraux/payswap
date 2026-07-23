/** POST /api/v1/blockchain/collateral — lock collateral on-chain */
import { NextRequest } from "next/server";
import { z } from "zod";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const schema = z.object({
  providerId: z.string(),
  assetCode: z.string(),
  amount: z.string(),
  ratio: z.number().min(0).max(1).default(0.9),
  network: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const result = await blockchainService.lockCollateral(input);
  return apiSuccess(result, 201);
}

export const POST = withErrorHandler(handlePost);
