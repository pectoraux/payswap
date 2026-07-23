/**
 * GET /api/v1/docs — OpenAPI JSON spec
 */
import { NextResponse } from "next/server";
import { openApiSpec } from "@/lib/api-docs/openapi-spec";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(openApiSpec);
}
