import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, apiError } from "@/lib/core/api-helpers";

async function handleGet(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const account = await iamService.getServiceAccount(id);
  if (!account) return apiError("NOT_FOUND", "Service account not found", 404);
  return apiSuccess(account);
}

async function handleDelete(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await iamService.disableServiceAccount(id);
  return apiSuccess({ disabled: true });
}

export const GET = withErrorHandler(handleGet);
export const DELETE = withErrorHandler(handleDelete);
