/** GET /api/v1/ledger — list transactions + verify integrity */
import { NextRequest } from "next/server";
import { ledgerService } from "@/lib/core/ledger/ledger-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const verify = searchParams.get("verify") === "true";
  if (verify) {
    const integrity = await ledgerService.verifyIntegrity();
    return apiSuccess(integrity);
  }
  const accountId = searchParams.get("accountId") ?? undefined;
  const txns = await ledgerService.listTransactions({ accountId });
  return apiSuccess(txns);
}

export const GET = withErrorHandler(handleGet);
