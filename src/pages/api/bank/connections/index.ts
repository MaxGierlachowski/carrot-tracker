import { randomBytes } from "node:crypto";

import { t } from "@/lib/i18n";
import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { env } from "@/server/env";
import { badRequest, handle, json, readBody } from "@/server/http";
import * as banking from "@/server/repositories/banking";
import {
  isBankingConfigured,
  listAspsps,
  startAuthorization,
} from "@/server/services/banking/enableBanking";
import { APP_STATE_PREFIX } from "@/server/services/banking/finishConnection";
import { connectBankBody } from "@/shared/schemas";

/** Ask for no more than this, even where a bank allows longer. */
const MAX_CONSENT_DAYS = 180;

/** This tracker's bank connections, and whether the server can make new ones. */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  return json({
    configured: isBankingConfigured(),
    data: await banking.listForTracker(locals.pb, trackerId),
  });
});

/**
 * Starts connecting a bank: records a pending connection and answers the
 * bank's login URL for the browser to go to. The bank sends the user back to
 * /api/bank/callback.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });
  if (!isBankingConfigured()) throw badRequest("Bank sync is not configured", "not_configured");

  const { bankName, country, client } = await readBody(request, connectBankBody);
  const bank = (await listAspsps(country)).find((a) => a.name === bankName);
  if (!bank) throw badRequest(t('Unknown bank "{name}" in {country}', { name: bankName, country }));

  const consentSeconds = Math.min(
    bank.maximum_consent_validity ?? MAX_CONSENT_DAYS * 86400,
    MAX_CONSENT_DAYS * 86400,
  );
  // A minute's margin: asking for exactly the maximum can be rejected as over it.
  const validUntil = new Date(Date.now() + (consentSeconds - 60) * 1000);

  const adminPb = await getAdminPb();
  const state = (client === "app" ? APP_STATE_PREFIX : "") + randomBytes(24).toString("hex");
  const connectionId = await banking.createPending(adminPb, {
    trackerId,
    userId: user.id,
    bankName: bank.name,
    country: bank.country,
    authState: state,
  });

  try {
    const { url } = await startAuthorization({
      aspsp: { name: bank.name, country: bank.country },
      state,
      redirectUrl: `${env.PUBLIC_SITE_URL}/api/bank/callback`,
      validUntil,
    });
    return json({ data: { url, connectionId } }, 201);
  } catch (err) {
    await banking.removeConnection(adminPb, connectionId).catch(() => {});
    throw err;
  }
});
