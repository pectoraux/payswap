import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

async function handleGet() {
  const roles = await iamService.listRoles();
  return apiSuccess(roles);
}

export const GET = withErrorHandler(handleGet);
