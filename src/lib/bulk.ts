/** Changing many bookings at once, from the web's selection bar or the app's select mode. */
import type { ApiClient } from "@/lib/api-client";
import { t, tn } from "@/lib/i18n";
import type { BulkAction, BulkResult, Id } from "@/shared/types";

export const countLabel = (n: number) => tn("{count} transaction", "{count} transactions", n);

const done: Record<BulkAction, (n: number) => string> = {
  delete: (n) => t("Deleted {transactions}", { transactions: countLabel(n) }),
  setCategory: (n) => t("Category set on {transactions}", { transactions: countLabel(n) }),
  setAccount: (n) => t("Moved {transactions}", { transactions: countLabel(n) }),
  assignTrip: (n) => t("Added {transactions} to the trip", { transactions: countLabel(n) }),
};

/** Runs one bulk action and answers with what to tell the user. */
export async function bulkChange(
  client: ApiClient,
  action: BulkAction,
  ids: Id[],
  value?: string | null,
): Promise<string> {
  const result = await client.post<BulkResult>("/api/transactions/bulk", {
    action,
    ids,
    ...(action === "delete" ? {} : { value }),
  });
  return done[action](result.affected);
}
