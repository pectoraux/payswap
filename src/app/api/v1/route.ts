/**
 * API Root — /api/v1
 * Lists available endpoints.
 */
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    name: "PaySwap API",
    version: "1.0.0",
    description: "Global payment infrastructure platform",
    endpoints: {
      health: "/api/v1/health",
      docs: "/api/v1/docs",
      intents: "/api/v1/intents",
      organizations: "/api/v1/organizations",
      apiKeys: "/api/v1/api-keys",
      auditLogs: "/api/v1/audit-logs",
    },
    documentation: "/docs",
  });
}
