import type PocketBase from "pocketbase";

import * as accountsRepo from "@/server/repositories/accounts";
import * as banking from "@/server/repositories/banking";
import type { Id } from "@/shared/types";

import { refreshAccountInfo } from "./accountInfo";
import { createSession } from "./enableBanking";
import { accountDetails, accountIban, accountLabel } from "./normalize";

/** States of connections started in the native app carry this prefix. */
export const APP_STATE_PREFIX = "app-";

/** Where the app listens for the bank's answer; matches `scheme` in app/app.json. */
export const APP_RETURN_URL = "carrottracker://bank-callback";

export type ConnectOutcome = "connected" | "cancelled" | "invalid" | "error";

interface BankAnswer {
  state: string;
  code: string | null;
  error: string | null;
}

/**
 * Finishes a connection once the bank sent the user back.
 *
 * The `state` ties the answer to the pending connection this user started;
 * anything else is rejected, so a crafted link cannot attach someone else's
 * bank session to this tracker or this user's session to another.
 */
export async function finishConnection(
  adminPb: PocketBase,
  userId: Id,
  { state, code, error }: BankAnswer,
): Promise<{ outcome: ConnectOutcome; connectionId?: Id }> {
  const isValidState = new RegExp(`^(${APP_STATE_PREFIX})?[0-9a-f]{48}$`).test(state);
  const conn = isValidState ? await banking.findByAuthState(adminPb, state) : null;
  if (!conn || conn.userId !== userId) return { outcome: "invalid" };

  if (error || !code) {
    await banking.removeConnection(adminPb, conn.id);
    return { outcome: "cancelled" };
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
    return { outcome: "connected", connectionId: conn.id };
  } catch (err) {
    console.error("[bank] session creation failed:", err);
    await banking.updateConnection(adminPb, conn.id, {
      status: "error",
      authState: null,
      lastError: err instanceof Error ? err.message : "Could not finish connecting",
    });
    return { outcome: "error", connectionId: conn.id };
  }
}
