/** GET /api/v1/reserve-network/capacity — aggregate capacity */
import { NextRequest } from "next/server";
import { virtualReserveNetworkService } from "@/lib/core/virtual-reserve/virtual-reserve-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const currency = searchParams.get("currency") ?? "GHS";
  const capacity = await virtualReserveNetworkService.getAggregateCapacity(currency);
  return apiSuccess(capacity);
}

export const GET = withErrorHandler(handleGet);
