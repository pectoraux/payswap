/** GET /api/v1/extensions — list marketplace extensions (with lazy seed) */
import { NextRequest } from "next/server";
import { extensionService } from "@/lib/core/extensions/extension-service";
import { apiSuccess, withErrorHandler } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  // Lazy-seed extensions on first access
  try { await extensionService.seedExtensions(); } catch {}

  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") ?? undefined;
  const featured = searchParams.get("featured") === "true";
  const search = searchParams.get("search") ?? undefined;

  const extensions = await extensionService.listExtensions({ category, featured, search });
  return apiSuccess(extensions);
}

export const GET = withErrorHandler(handleGet);
