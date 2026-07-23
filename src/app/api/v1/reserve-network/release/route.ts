/** POST /api/v1/reserve-network/release — release a reservation */
import { NextRequest } from "next/server";
import { z } from "zod";
import { virtualReserveNetworkService } from "@/lib/core/virtual-reserve/virtual-reserve-service";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

const releaseSchema = z.object({
  reservationId: z.string().min(1),
  action: z.enum(["release", "use", "fail"]).default("release"),
  reason: z.string().optional(),
});

async function handlePost(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const body = await req.json().catch(() => ({}));
  const input = validate(releaseSchema, body);
  let reservation;
  if (input.action === "use") reservation = await virtualReserveNetworkService.useReservation(input.reservationId);
  else if (input.action === "fail") reservation = await virtualReserveNetworkService.failReservation(input.reservationId, input.reason ?? "Settlement failed");
  else reservation = await virtualReserveNetworkService.releaseReservation(input.reservationId, input.reason);
  return apiSuccess(reservation);
}

export const POST = withErrorHandler(handlePost);
