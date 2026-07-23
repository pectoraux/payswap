/** GET /api/v1/wallets/:id/balances + POST (credit/debit) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { walletService } from "@/lib/core/wallet/wallet-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const actionSchema = z.object({
  action: z.enum(["credit", "debit", "lock", "unlock"]),
  currency: z.string().min(3),
  amount: z.string(),
  reference: z.string(),
  description: z.string().optional(),
  destinationWalletId: z.string().optional(),
});

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const balances = await walletService.getBalances(id);
  return apiSuccess(balances);
}

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(actionSchema, body);
  let result;
  if (input.action === "credit") result = await walletService.credit({ walletId: id, ...input });
  else if (input.action === "debit") result = await walletService.debit({ walletId: id, ...input });
  else if (input.action === "lock") result = await walletService.lock(id, input.currency, input.amount);
  else result = await walletService.unlock(id, input.currency, input.amount);
  return apiSuccess(result);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
