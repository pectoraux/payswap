/** GET /api/v1/blockchain/transactions/:id (by txHash) */
import { NextRequest } from "next/server";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const txn = await blockchainService.getTransaction(id);
  if (!txn) throw new NotFoundError("BlockchainTransaction");
  return apiSuccess(txn);
}

export const GET = withErrorHandler(handleGet);
