import { formatDate } from "@/lib/format";
import type { BankSyncResult } from "@/shared/types";

/** What a sync answers, from "Sync now" or from saving an account's mapping. */
export interface SyncOutcome {
  status: "ok" | "skipped" | "expired" | "error";
  message?: string;
  accounts: BankSyncResult[];
}

export function summarizeSync(outcome: SyncOutcome): string {
  if (outcome.status !== "ok") return outcome.message ?? `Sync ${outcome.status}`;
  const created = outcome.accounts.reduce((n, a) => n + a.created, 0);
  const matched = outcome.accounts.reduce((n, a) => n + a.matched, 0);
  const failed = outcome.accounts.filter((a) => a.error).length;
  const parts = [`${created} new`, `${matched} matched to existing`];
  if (failed) parts.push(`${failed} account(s) failed`);
  const limited = outcome.accounts
    .filter((a) => a.limitedFrom)
    .map((a) => `${a.name}: the bank only goes back to ${formatDate(a.limitedFrom!)}`);
  return [`Synced: ${parts.join(", ")}`, ...limited].join(". ");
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
  { code: "AT", label: "Austria" },
  { code: "DE", label: "Germany" },
  { code: "CH", label: "Switzerland" },
  { code: "IT", label: "Italy" },
  { code: "NL", label: "Netherlands" },
  { code: "FR", label: "France" },
  { code: "ES", label: "Spain" },
];
