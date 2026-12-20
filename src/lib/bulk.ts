/** Changing many bookings at once, from the web's selection bar or the app's select mode. */
import type { ApiClient } from "@/lib/api-client";
import type { BulkAction, BulkResult, Id } from "@/shared/types";

export const countLabel = (n: number) => (n === 1 ? "1 transaction" : `${n} transactions`);

const done: Record<BulkAction, (n: number) => string> = {
  delete: (n) => `Deleted ${countLabel(n)}`,
  setCategory: (n) => `Category set on ${countLabel(n)}`,
  setAccount: (n) => `Moved ${countLabel(n)}`,
  assignTrip: (n) => `Added ${countLabel(n)} to the trip`,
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
