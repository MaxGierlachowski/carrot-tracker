import { bankNote } from "@/lib/bankNotes";
import { formatDate } from "@/lib/format";
import { msg, t, tn } from "@/lib/i18n";
import type { BankSyncResult } from "@/shared/types";

/** What a sync answers, from "Sync now" or from saving an account's mapping. */
export interface SyncOutcome {
  status: "ok" | "skipped" | "expired" | "error";
  message?: string;
  accounts: BankSyncResult[];
}

export function summarizeSync(outcome: SyncOutcome): string {
  if (outcome.status !== "ok")
    return outcome.message ? bankNote(outcome.message) : t("The sync did not finish.");
  const created = outcome.accounts.reduce((n, a) => n + a.created, 0);
  const matched = outcome.accounts.reduce((n, a) => n + a.matched, 0);
  const failed = outcome.accounts.filter((a) => a.error).length;
  const parts = [t("{created} new", { created }), t("{matched} matched to existing", { matched })];
  if (failed) parts.push(tn("{count} account failed", "{count} accounts failed", failed));
  const limited = outcome.accounts
    .filter((a) => a.limitedFrom)
    .map((a) =>
      t("{name}: the bank only goes back to {date}", {
        name: a.name,
        date: formatDate(a.limitedFrom!),
      }),
    );
  return [t("Synced: {parts}", { parts: parts.join(", ") }), ...limited].join(". ");
}

/** Whole days until `iso`, negative once it has passed. */
export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.parse(iso) - Date.now()) / 86_400_000);
}

/** Consent ending this soon gets a "Renew soon" warning. */
export const renewSoonDays = 14;

/** Countries the bank picker offers, the ones Enable Banking covers that we use. */
export const bankCountries = [
  { code: "AT", label: msg("Austria") },
  { code: "DE", label: msg("Germany") },
  { code: "CH", label: msg("Switzerland") },
  { code: "IT", label: msg("Italy") },
  { code: "NL", label: msg("Netherlands") },
  { code: "FR", label: msg("France") },
  { code: "ES", label: msg("Spain") },
];
