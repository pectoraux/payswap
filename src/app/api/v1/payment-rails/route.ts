/** GET /api/v1/payment-rails + POST (register provider) */
import { NextRequest } from "next/server";
import { z } from "zod";
import { listRailProviders, findProvidersForCountry } from "@/lib/core/payment-rail/rail-providers";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, validate, AuthenticationError } from "@/lib/core/api-helpers";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const country = searchParams.get("country");
  const currency = searchParams.get("currency");
  if (country && currency) {
    const providers = findProvidersForCountry(country, currency);
    return apiSuccess(providers.map((p) => ({
      name: p.name, displayName: p.displayName, providerType: p.providerType,
      countries: p.supportedCountries, currencies: p.supportedCurrencies, methods: p.supportedMethods,
    })));
  }
  const providers = listRailProviders();
  return apiSuccess(providers.map((p) => ({
    name: p.name, displayName: p.displayName, providerType: p.providerType,
    countries: p.supportedCountries, currencies: p.supportedCurrencies, methods: p.supportedMethods,
  })));
}

export const GET = withErrorHandler(handleGet);
