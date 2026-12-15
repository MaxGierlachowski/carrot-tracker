import { requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as banking from "@/server/repositories/banking";
import { refreshAccountInfo } from "@/server/services/banking/accountInfo";
import { createSession } from "@/server/services/banking/enableBanking";
import { accountDetails, accountIban, accountLabel } from "@/server/services/banking/normalize";

const SETTINGS = "/dashboard/settings?tab=integrations";

/**
 * Where the bank sends the user back after they approve (or refuse) access.
 *
 * The `state` ties the redirect to the pending connection this user started;
 * anything else is rejected, so a crafted link cannot attach someone else's
 * bank session to this tracker or this user's session to another.
 */
export const GET = handle(async ({ url, locals, redirect }) => {
  const user = requireUser(locals);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code");
  const bankError = url.searchParams.get("error");

  const adminPb = await getAdminPb();
  const conn = /^[0-9a-f]{48}$/.test(state) ? await banking.findByAuthState(adminPb, state) : null;
  if (!conn || conn.userId !== user.id) return redirect(`${SETTINGS}&bank=invalid`);

  if (bankError || !code) {
    await banking.removeConnection(adminPb, conn.id);
    return redirect(`${SETTINGS}&bank=cancelled`);
  }

  try {
    const session = await createSession(code);
    await banking.updateConnection(adminPb, conn.id, {
      status: "active",
      sessionId: session.session_id,
      authState: null,
      validUntil: session.access?.valid_until ?? null,
      lastError: null,
    });

    // Reconnecting after a consent expired: the bank hands out new account
    // uids, so carry each old mapping over by IBAN and retire the old
    // connection rather than making the user set everything up again.
    const previous = (await banking.listTrackerAccountSecrets(adminPb, conn.trackerId)).filter(
      (a) => a.connectionId !== conn.id && a.iban,
    );
    const retired = new Set<string>();

    for (const acc of session.accounts ?? []) {
      const iban = accountIban(acc);
      const before = iban ? previous.find((p) => p.iban === iban && p.accountId) : undefined;
      // Otherwise link straight away when the tracker has an account with this IBAN.
      const existing =
        before || !iban ? null : await accountsRepo.findByIban(adminPb, conn.trackerId, iban);
      const created = await banking.upsertAccount(adminPb, {
        trackerId: conn.trackerId,
        connectionId: conn.id,
        uid: acc.uid,
        iban,
        name: accountLabel(acc),
        details: accountDetails(acc),
        customName: before?.customName ?? null,
        currency: acc.currency ?? null,
        accountId: before?.accountId ?? existing?.id ?? null,
        syncFrom: before?.syncFrom ?? null,
      });
      if (before) {
        await banking.updateAccount(adminPb, created.id, {
          syncEnabled: before.syncEnabled,
          lastBookingDate: before.lastBookingDate,
        });
        retired.add(before.connectionId);
      }
    }

    for (const oldId of retired) {
      const old = await banking.getConnectionSecrets(adminPb, oldId);
      if (old && old.status !== "active") await banking.removeConnection(adminPb, oldId);
    }
    // The session already carried each account's details; balances help the
    // user tell look-alike accounts apart while mapping them.
    await refreshAccountInfo(adminPb, conn.id);
    return redirect(`${SETTINGS}&bank=connected&connection=${conn.id}`);
  } catch (err) {
    console.error("[bank] session creation failed:", err);
    await banking.updateConnection(adminPb, conn.id, {
      status: "error",
      authState: null,
      lastError: err instanceof Error ? err.message : "Could not finish connecting",
    });
    return redirect(`${SETTINGS}&bank=error`);
  }
});
