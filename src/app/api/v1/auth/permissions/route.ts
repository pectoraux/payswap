import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

async function handleGet() {
  const permissions = await iamService.listPermissions();
  return apiSuccess(permissions);
}

export const GET = withErrorHandler(handleGet);
