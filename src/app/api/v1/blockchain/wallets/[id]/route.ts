/** GET /api/v1/blockchain/wallets/:id (returns wallet + balance) */
import { NextRequest } from "next/server";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const wallet = await blockchainService.getWallet(id);
  if (!wallet) throw new NotFoundError("BlockchainWallet");
  const balance = await blockchainService.getBalance(id);
  return apiSuccess({ wallet, balance });
}

export const GET = withErrorHandler(handleGet);
