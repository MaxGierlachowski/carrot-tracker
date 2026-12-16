/**
 * What a transaction row says besides its description, shared by the web's
 * mobile list and the native app's list.
 */
import type { TransactionRow } from "@/lib/transactionQuery";

/** How a list names a category: label and emoji, custom categories included. */
export type DescribeCategory = (name: string) => { label: string; emoji: string };

/** `N26 Main → N26 Savings` for a transfer. */
export function transferRoute(row: TransactionRow): string {
  const pair = row.transferPair;
  return `${pair?.fromAccountName ?? "Unknown account"} → ${pair?.toAccountName ?? "Unknown account"}`;
}

/** `🛒 Groceries · N26 Main`: on a phone the category moves into the sub line. */
export function compactSubLine(row: TransactionRow, describe: DescribeCategory): string {
  if (row.type === "transfer") return transferRoute(row);
  const category = describe(row.category);
  const context = row.recurringId ? "Recurring" : row.accountName;
  return [`${category.emoji} ${category.label}`, context].filter(Boolean).join(" · ");
}
