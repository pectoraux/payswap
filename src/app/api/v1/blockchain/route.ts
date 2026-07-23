/** GET /api/v1/blockchain/networks + GET /blockchain (overview) */
import { NextRequest } from "next/server";
import { blockchainService } from "@/lib/core/blockchain/blockchain-service";
import { listBlockchainProviders } from "@/lib/core/blockchain/providers/blockchain-providers";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const stats = searchParams.get("stats") === "true";
  if (stats) {
    const s = await blockchainService.getStats();
    return apiSuccess(s);
  }
  const [networks, providers] = await Promise.all([
    blockchainService.listNetworks(),
    Promise.resolve(listBlockchainProviders().map((p) => ({ name: p.network, displayName: p.displayName, networkType: p.networkType, isTestnet: p.isTestnet }))),
  ]);
  return apiSuccess({ networks, providers });
}

export const GET = withErrorHandler(handleGet);
