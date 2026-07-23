import { NextRequest } from "next/server";
import { z } from "zod";
import { iamService } from "@/lib/core/iam/iam-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({ email: z.string().email(), role: z.string().default("DEVELOPER"), inviterId: z.string() });

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  const inviteId = await iamService.createInvitation({ organizationId: id, ...input });
  return apiSuccess({ inviteId }, 201);
}

export const POST = withErrorHandler(handlePost);
