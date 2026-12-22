/**
 * What a transaction row says besides its description, shared by the web's
 * mobile list and the native app's list.
 */

import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { TransactionRow } from "@/lib/transactionQuery";

/** How a list names a category: label and emoji, custom categories included. */
export type DescribeCategory = (name: string) => { label: string; emoji: string };

/** `N26 Main → N26 Savings` for a transfer. */
export function transferRoute(row: TransactionRow): string {
  const pair = row.transferPair;
  return `${pair?.fromAccountName ?? t("Unknown account")} → ${pair?.toAccountName ?? t("Unknown account")}`;
}

/** `A gift, revealed on 25 Dec` for others, `REWE · surprise until 25 Dec` for the buyer. */
export function surpriseLine(row: TransactionRow): string | null {
  if (row.type === "transfer" || !row.surpriseUntil) return null;
  const until = formatPattern(parseDateString(row.surpriseUntil), "d MMM");
  if (row.isHidden) return t("A gift, revealed on {until}", { until });
  return t("{name} · surprise until {until}", {
    name: row.merchant?.name ?? t("No merchant found"),
    until,
  });
}

/** `🛒 Groceries · N26 Main`: on a phone the category moves into the sub line. */
export function compactSubLine(row: TransactionRow, describe: DescribeCategory): string {
  if (row.type === "transfer") return transferRoute(row);
  const surprise = surpriseLine(row);
  if (surprise) return surprise;
  const category = describe(row.category);
  const context = row.recurringId ? t("Recurring") : row.accountName;
  return [`${category.emoji} ${category.label}`, context].filter(Boolean).join(" · ");
}
