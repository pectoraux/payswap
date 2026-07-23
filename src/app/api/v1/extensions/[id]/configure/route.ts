/** POST /api/v1/extensions/:id/configure — update extension configuration */
import { NextRequest } from "next/server";
import { z } from "zod";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler, validate } from "@/lib/core/api-helpers";

const schema = z.object({
  installId: z.string().min(1),
  config: z.record(z.string(), z.any()),
});

async function handlePost(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: _id } = await params;
  const body = await req.json().catch(() => ({}));
  const input = validate(schema, body);
  await extensionService.configure(input.installId, input.config);
  return apiSuccess({ configured: true });
}

export const POST = withErrorHandler(handlePost);
