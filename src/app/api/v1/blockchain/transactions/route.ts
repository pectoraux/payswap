/** GET /api/v1/blockchain/transactions + GET /:id */
import { NextRequest } from "next/server";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const network = searchParams.get("network") ?? undefined;
  const type = searchParams.get("type") ?? undefined;
  const status = searchParams.get("status") ?? undefined;
  const txns = await blockchainService.listTransactions({ network, type, status });
  return apiSuccess(txns);
}

export const GET = withErrorHandler(handleGet);
