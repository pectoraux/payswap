import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const identityId = searchParams.get("identityId");
  const depthParam = searchParams.get("depth");
  if (!identityId) return apiError("VALIDATION_ERROR", "identityId query param is required", 422);
  const depth = depthParam ? parseInt(depthParam, 10) : 2;
  if (Number.isNaN(depth) || depth < 1 || depth > 5) {
    return apiError("VALIDATION_ERROR", "depth must be an integer between 1 and 5", 422);
  }
  const graph = await iamService.getIdentityGraph(identityId, depth);
  return apiSuccess(graph);
}

export const GET = withErrorHandler(handleGet);
