/** GET /api/v1/blockchain/wallets + POST (create wallet) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const createSchema = z.object({
  network: z.string().default("stellar"),
  ownerId: z.string(),
  ownerType: z.string(),
  paySwapWalletId: z.string().optional(),
  custodyType: z.enum(["MANAGED", "EXTERNAL"]).default("MANAGED"),
});

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const ownerId = searchParams.get("ownerId") ?? undefined;
  const network = searchParams.get("network") ?? undefined;
  const wallets = await blockchainService.listWallets({ ownerId, network });
  return apiSuccess(wallets);
}

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(createSchema, body);
  const wallet = await blockchainService.createWallet(input);
  return apiSuccess(wallet, 201);
}

export const GET = withErrorHandler(handleGet);
export const POST = withErrorHandler(handlePost);
