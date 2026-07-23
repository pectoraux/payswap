/** POST /api/v1/extensions/seed — seed catalog (for dev/testing) */
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

async function handlePost() {
  await extensionService.seedExtensions();
  return apiSuccess({ seeded: true });
}

export const POST = withErrorHandler(handlePost);
