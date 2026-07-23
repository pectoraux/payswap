/** GET /api/v1/settlement-network/graph — full network graph */
import { NextRequest } from "next/server";
import { settlementNetworkGraphService } from "@/lib/core/network-graph/graph-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const graph = await settlementNetworkGraphService.getGraph();
  return apiSuccess(graph);
}

export const GET = withErrorHandler(handleGet);
