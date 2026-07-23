/** GET /api/v1/balances — list all wallet balances for org */
import { NextRequest } from "next/server";
import { walletService } from "@/lib/core/wallet/wallet-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const wallets = await walletService.list();
  const allBalances = await Promise.all(wallets.map(async (w) => ({ walletId: w.id, ownerType: w.ownerType, balances: w.balances })));
  return apiSuccess(allBalances);
}

export const GET = withErrorHandler(handleGet);
