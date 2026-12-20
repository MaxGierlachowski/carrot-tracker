import type { ApiClient } from "@/lib/api-client";
import type { Transaction } from "@/shared/types";

/**
 * Bookings to add to a new series that the look-alike search missed: same
 * direction, not in a series yet, and not already listed.
 */
export async function searchToLink(
  client: ApiClient,
  query: string,
  source: Transaction,
  listed: Transaction[],
): Promise<Transaction[]> {
  const found = await client.post<Transaction[]>("/api/recurring/search-transactions", {
    query: query.trim(),
    type: source.type,
  });
  const known = new Set([source.id, ...listed.map((t) => t.id)]);
  return found.filter((t) => !known.has(t.id) && !t.recurringId);
}
