/** GET /api/v1/twin-tokens — list + supply stats + POST (deposit/withdraw) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { twinTokenService } from "@/lib/core/twin-token/twin-token-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const actionSchema = z.object({
  action: z.enum(["deposit", "withdraw", "mint", "burn"]),
  walletId: z.string(),
  currency: z.string().min(3), // fiat currency for deposit/withdraw, or token code for mint/burn
  amount: z.string(),
  reference: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) {
    const s = await twinTokenService.getSupplyStats();
    return apiSuccess(s);
  }
  const tokens = await twinTokenService.list();
  return apiSuccess(tokens);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(actionSchema, body);
  const reference = input.reference ?? `tt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  let result;
  if (input.action === "deposit") result = await twinTokenService.deposit({ walletId: input.walletId, fiatCurrency: input.currency, amount: input.amount, reference });
  else if (input.action === "withdraw") result = await twinTokenService.withdraw({ walletId: input.walletId, fiatCurrency: input.currency, amount: input.amount, reference });
  else if (input.action === "mint") result = await twinTokenService.mint({ tokenCode: input.currency, amount: input.amount, walletId: input.walletId, reference });
  else result = await twinTokenService.burn({ tokenCode: input.currency, amount: input.amount, walletId: input.walletId, reference });

  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
