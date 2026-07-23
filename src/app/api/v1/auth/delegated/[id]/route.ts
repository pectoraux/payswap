import { NextRequest } from "next/server";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

async function handleDelete(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await iamService.revokeDelegation(id);
  return apiSuccess({ revoked: true });
}

export const DELETE = withErrorHandler(handleDelete);
