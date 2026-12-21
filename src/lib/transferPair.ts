/** A transfer between two own accounts: what it shows and undoing the link. */
import type { ApiClient } from "@/lib/api-client";
import { formatCurrency, formatDate } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { TransferPair } from "@/shared/types";

/** Splits the pair back into an expense and an income that count again. */
export const unlinkTransfer = (client: ApiClient, linkId: string) =>
  client.delete(`/api/transfer-links/${linkId}`);

/** Both sides of the transfer in two lines, for a details sheet. */
export function transferDetails(pair: TransferPair): string {
  const lines = [
    t("Out: {description}, {date}, from {account}", {
      description: pair.expenseDescription,
      date: formatDate(pair.expenseDate),
      account: pair.fromAccountName ?? t("unknown account"),
    }),
    t("In: {description}, {date}, to {account}", {
      description: pair.incomeDescription,
      date: formatDate(pair.incomeDate),
      account: pair.toAccountName ?? t("unknown account"),
    }),
    t("{amount} · match confidence {confidence}%", {
      amount: formatCurrency(pair.amount),
      confidence: pair.confidence,
    }),
  ];
  if (!pair.linkId) {
    lines.push(t("Auto-detected. Save it to keep it linked across refreshes."));
  }
  return lines.join("\n");
}
