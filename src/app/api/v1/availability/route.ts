/** GET /api/v1/availability — global financial availability API */
import { NextRequest } from "next/server";
import { authenticateApiKey } from "@/lib/core/auth/auth";
import { apiSuccess, withErrorHandler, AuthenticationError } from "@/lib/core/api-helpers";
import { countryAdapterService } from "@/lib/core/country/country-adapter-service";
import { CountryCode } from "@/lib/packages/shared";
import { db } from "@/lib/db";

async function handleGet(req: NextRequest) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) throw new AuthenticationError();
  const { searchParams } = new URL(req.url);
  const country = searchParams.get("country");

  if (country) {
    const config = countryAdapterService.getStaticConfig(country as CountryCode);
    if (!config) return apiSuccess({ country, available: false });
    return apiSuccess({
      country,
      currency: config.currency,
      paymentMethods: [...config.mobileMoney, ...config.bankRails, ...config.cardProcessors],
      liquidity: "available",
      settlementTime: "instant",
      complianceProvider: config.complianceProvider,
      identityProvider: config.identityProvider,
    });
  }

  // Return all countries
  const results = [];
  for (const code of [CountryCode.GH, CountryCode.NG, CountryCode.KE]) {
    const config = countryAdapterService.getStaticConfig(code);
    if (config) {
      results.push({
        country: code,
        currency: config.currency,
        paymentMethods: [...config.mobileMoney, ...config.bankRails, ...config.cardProcessors],
        liquidity: "available",
        settlementTime: "instant",
      });
    }
  }
  return apiSuccess(results);
}

export const GET = withErrorHandler(handleGet);
