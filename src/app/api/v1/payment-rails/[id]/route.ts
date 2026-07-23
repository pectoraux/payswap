/** GET /api/v1/payment-rails/:name — get provider details + estimate fees */
import { NextRequest } from "next/server";
import { getRailProvider } from "@/lib/core/payment-rail/rail-providers";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { id } = await params;
  const provider = getRailProvider(id);
  return apiSuccess({
    name: provider.name, displayName: provider.displayName, providerType: provider.providerType,
    countries: provider.supportedCountries, currencies: provider.supportedCurrencies, methods: provider.supportedMethods,
  });
}

export const GET = withErrorHandler(handleGet);
