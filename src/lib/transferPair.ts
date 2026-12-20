/** A transfer between two own accounts: what it shows and undoing the link. */
import type { ApiClient } from "@/lib/api-client";
import { formatCurrency, formatDate } from "@/lib/format";
import type { TransferPair } from "@/shared/types";

/** Splits the pair back into an expense and an income that count again. */
export const unlinkTransfer = (client: ApiClient, linkId: string) =>
  client.delete(`/api/transfer-links/${linkId}`);

/** Both sides of the transfer in two lines, for a details sheet. */
export function transferDetails(pair: TransferPair): string {
  const auto = pair.linkId ? "" : "\nAuto-detected. Save it to keep it linked across refreshes.";
  return (
    `Out: ${pair.expenseDescription}, ${formatDate(pair.expenseDate)}, from ${pair.fromAccountName ?? "unknown account"}\n` +
    `In: ${pair.incomeDescription}, ${formatDate(pair.incomeDate)}, to ${pair.toAccountName ?? "unknown account"}\n` +
    `${formatCurrency(pair.amount)} · match confidence ${pair.confidence}%${auto}`
  );
}
