import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, parse } from "@/server/http";
import { isBankingConfigured, listAspsps } from "@/server/services/banking/enableBanking";
import { countryCode } from "@/shared/schemas";
import type { BankOption } from "@/shared/types";

/** The banks that can be connected in a country. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  if (!isBankingConfigured()) throw badRequest("Bank sync is not configured", "not_configured");

  const country = parse(countryCode, url.searchParams.get("country") ?? "AT");
  const banks: BankOption[] = (await listAspsps(country))
    .map((a) => ({
      name: a.name,
      country: a.country,
      logo: a.logo ?? null,
      maxConsentDays: a.maximum_consent_validity
        ? Math.floor(a.maximum_consent_validity / 86400)
        : null,
      beta: Boolean(a.beta),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return json({ data: banks });
});
