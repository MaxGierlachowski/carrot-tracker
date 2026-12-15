/**
 * The hook for "the user chose a category by hand".
 *
 * Called after every manual categorization -- the single-transaction edit and
 * the bulk "Set category" action -- so rule learning has one place to listen.
 * A no-op for now: the AI categorization work wires its learning in here.
 */
import type { Id } from "@/shared/types";

export async function onUserCategorized(
  trackerId: Id,
  transactionIds: readonly Id[],
  categoryId: string,
): Promise<void> {
  void trackerId;
  void transactionIds;
  void categoryId;
}
