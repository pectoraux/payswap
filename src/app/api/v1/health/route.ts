/**
 * GET /api/v1/health — Service health check
 *
 * Verifies database connectivity, event bus readiness, and version.
 */
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getEventBus } from "@/lib/core/events/event-bus";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();

  let databaseStatus: "connected" | "disconnected" = "disconnected";
  try {
    await db.$queryRaw`SELECT 1`;
    databaseStatus = "connected";
  } catch {
    databaseStatus = "disconnected";
  }

  // Touch event bus to ensure it's initialized
  const bus = getEventBus();
  const eventBusStatus = bus ? "ready" : "disconnected";

  const status = databaseStatus === "connected" ? "ok" : "degraded";

  return NextResponse.json(
    {
      status,
      version: "1.0.0",
      service: "payswap-api",
      timestamp,
      services: {
        database: databaseStatus,
        eventBus: eventBusStatus,
      },
    },
    { status: status === "ok" ? 200 : 503 }
  );
}
