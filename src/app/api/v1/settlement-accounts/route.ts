/** GET /api/v1/settlement-accounts + POST (connect/verify) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { liquidityCapacityService } from "@/lib/core/community/liquidity-capacity-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const connectSchema = z.object({
  action: z.enum(["connect", "verify"]).default("connect"),
  communityProviderId: z.string().optional(),
  liquidityProviderId: z.string().optional(),
  provider: z.string().optional(),
  accountReference: z.string().optional(),
  currency: z.string().min(3).optional(),
  country: z.string().min(2).optional(),
  availableBalance: z.string().optional(),
  accountId: z.string().optional(),
  verifiedBalance: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const communityProviderId = searchParams.get("communityProviderId") ?? undefined;
  const provider = searchParams.get("provider") ?? undefined;
  const accounts = await liquidityCapacityService.listAccounts({ communityProviderId, provider });
  return apiSuccess(accounts);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(connectSchema, body);
  let result;
  if (input.action === "verify" && input.accountId) {
    result = await liquidityCapacityService.verifyAccount(input.accountId, input.verifiedBalance ?? "0");
  } else {
    // connect requires provider, currency, country
    if (!input.provider || !input.currency || !input.country) {
      throw new Error("connect action requires provider, currency, and country");
    }
    result = await liquidityCapacityService.connectAccount({
      communityProviderId: input.communityProviderId,
      liquidityProviderId: input.liquidityProviderId,
      provider: input.provider,
      accountReference: input.accountReference ?? `ref_${Date.now()}`,
      currency: input.currency,
      country: input.country,
      availableBalance: input.availableBalance,
    });
  }
  return apiSuccess(result, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
