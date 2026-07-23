/** GET /api/v1/wallets/:id */
import { NextRequest } from "next/server";
import { walletService } from "@/lib/core/wallet/wallet-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const wallet = await walletService.getById(id);
  if (!wallet) throw new NotFoundError("Wallet");
  return apiSuccess(wallet);
}

export const GET = withErrorHandler(handleGet);
