import { format } from "date-fns";

import type { ListLookups } from "@/hooks/useListLookups";
import type { TransactionRow } from "@/hooks/useTransactions";
import { parseDateString } from "@/lib/format";
import { frequencyLabel } from "@/lib/transactionDisplay";
import type { Transaction } from "@/shared/types";

export function isTransfer(row: TransactionRow): boolean {
  return row.type === "transfer";
}

/** A real transaction, as dialogs and the API expect it. Transfer rows are not. */
export function asTransaction(row: TransactionRow): Transaction | null {
  return row.type === "transfer" ? null : (row as Transaction);
}

/** `N26 Main → N26 Savings` for a transfer. */
export function transferRoute(row: TransactionRow): string {
  const pair = row.transferPair;
  return `${pair?.fromAccountName ?? "Unknown account"} → ${pair?.toAccountName ?? "Unknown account"}`;
}

/**
 * The muted line under a row's description: who, then what ties it together.
 * `REWE · trip Berlin Weekend`, `Netflix · series Netflix, monthly`. Rows
 * without an account column (`withAccount`) end with the account instead.
 */
export function subLine(row: TransactionRow, lookups: ListLookups, withAccount: boolean): string {
  if (isTransfer(row)) return transferRoute(row);
  if (row.surpriseUntil) {
    const until = format(parseDateString(row.surpriseUntil), "d MMM");
    if (row.isHidden) return `A gift, revealed on ${until}`;
    return `${row.merchant?.name ?? "No merchant found"} · surprise until ${until}`;
  }
  const who = row.merchant?.name ?? "No merchant found";
  const trip = lookups.tripOf(row.id);
  const series = lookups.seriesOf(row.recurringId);
  let context: string | null = null;
  if (trip) context = `trip ${trip.title}`;
  else if (series)
    context = `series ${series.description}, ${frequencyLabel(series.frequency, series.interval)}`;
  else if (row.recurringId) context = "recurring";
  else if (withAccount) context = row.accountName;
  return context ? `${who} · ${context}` : who;
}

/** The accessible name of a row's actions. */
export function rowName(row: TransactionRow): string {
  return row.description || "transaction";
}
