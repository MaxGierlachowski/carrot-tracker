/**
 * Refreshes what the bank says about each account of a connection: its label,
 * details and balance. The balance is mostly there so the user can tell which
 * of several look-alike accounts (N26 Spaces) is which.
 *
 * Only called when the user is at the screen -- right after connecting and on
 * "Sync now" -- never by the scheduler: banks count unattended reads against a
 * small daily allowance that the transaction sync needs.
 */
import type PocketBase from "pocketbase";

import type { Id } from "@/shared/types";

import * as banking from "../../repositories/banking";
import { EnableBankingError, getAccountDetails, getBalances } from "./enableBanking";
import { accountDetails, accountLabel, pickBalance } from "./normalize";

export async function refreshAccountInfo(
  adminPb: PocketBase,
  connectionId: Id,
  opts: { details?: boolean } = {},
): Promise<void> {
  const accounts = await banking.listAccountSecrets(adminPb, connectionId);

  await Promise.all(
    accounts.map(async (account) => {
      try {
        const patch: banking.AccountPatch = {};
        if (opts.details) {
          const info = await getAccountDetails(account.uid);
          patch.name = accountLabel(info);
          patch.details = accountDetails(info);
        }
        const balance = pickBalance(await getBalances(account.uid));
        if (balance && (!account.currency || balance.currency === account.currency)) {
          patch.balance = { amount: balance.amount, at: balance.at ?? new Date().toISOString() };
        }
        if (Object.keys(patch).length) await banking.updateAccount(adminPb, account.id, patch);
      } catch (err) {
        // Best effort: a bank that does not offer details or balances for an
        // account must not stand in the way of syncing it.
        if (err instanceof EnableBankingError && err.isSessionGone) return;
        console.warn(
          `[bank] could not refresh account ${account.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }),
  );
}
