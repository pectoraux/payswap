/** GET /api/v1/blockchain/assets + GET /:id (on-chain assets) */
import { NextRequest } from "next/server";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const assets = await blockchainService.listOnChainAssets();
  return apiSuccess(assets);
}

export const GET = withErrorHandler(handleGet);
