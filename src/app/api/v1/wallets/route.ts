/** GET /api/v1/wallets + POST (create) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { walletService } from "@/lib/core/wallet/wallet-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";
import { WalletOwnerType } from "@/lib/packages/shared/m4";

const createSchema = z.object({
  ownerId: z.string(),
  ownerType: z.nativeEnum(WalletOwnerType),
  label: z.string().optional(),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const ownerType = searchParams.get("ownerType") as WalletOwnerType | null;
  const wallets = await walletService.list({ ownerType: ownerType ?? undefined });
  return apiSuccess(wallets);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const wallet = await walletService.create(input);
  return apiSuccess(wallet, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
