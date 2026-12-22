import type { ListLookups } from "@/hooks/useListLookups";
import type { TransactionRow } from "@/hooks/useTransactions";
import { t } from "@/lib/i18n";
import { surpriseLine, transferRoute } from "@/lib/rowDisplay";
import { frequencyLabel } from "@/lib/transactionDisplay";
import type { Transaction } from "@/shared/types";

export { transferRoute };

export function isTransfer(row: TransactionRow): boolean {
  return row.type === "transfer";
}

/** A real transaction, as dialogs and the API expect it. Transfer rows are not. */
export function asTransaction(row: TransactionRow): Transaction | null {
  return row.type === "transfer" ? null : (row as Transaction);
}

/**
 * The muted line under a row's description: who, then what ties it together.
 * `REWE · trip Berlin Weekend`, `Netflix · series Netflix, monthly`. Rows
 * without an account column (`withAccount`) end with the account instead.
 */
export function subLine(row: TransactionRow, lookups: ListLookups, withAccount: boolean): string {
  if (isTransfer(row)) return transferRoute(row);
  const surprise = surpriseLine(row);
  if (surprise) return surprise;
  const who = row.merchant?.name ?? t("No merchant found");
  const trip = lookups.tripOf(row.id);
  const series = lookups.seriesOf(row.recurringId);
  let context: string | null = null;
  if (trip) context = t("trip {title}", { title: trip.title });
  else if (series)
    context = t("series {description}, {frequency}", {
      description: series.description,
      frequency: frequencyLabel(series.frequency, series.interval),
    });
  else if (row.recurringId) context = t("recurring");
  else if (withAccount) context = row.accountName;
  return context ? `${who} · ${context}` : who;
}

/** The accessible name of a row's actions. */
export function rowName(row: TransactionRow): string {
  return row.description || t("transaction");
}
