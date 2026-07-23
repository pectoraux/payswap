/** GET /api/v1/reserve-network/reservations/:id — fetch reservation + list */
import { NextRequest } from "next/server";
import { virtualReserveNetworkService } from "@/lib/core/virtual-reserve/virtual-reserve-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError, NotFoundError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const reservation = await virtualReserveNetworkService.getReservation(id);
  if (!reservation) throw new NotFoundError("Reservation");
  return apiSuccess(reservation);
}

export const GET = withErrorHandler(handleGet);
