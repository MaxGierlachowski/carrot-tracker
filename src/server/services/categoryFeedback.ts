/**
 * The hook for "the user chose a category by hand" on rows that are not being
 * edited through a request-scoped single-row path -- today the bulk
 * "Set category" action.
 *
 * It hands over to the AI pipeline's `learnFromCorrection`, which writes the
 * category, confirms the rows, learns a merchant rule and logs corrections of
 * automatic categories. Because that write needs the previous category to
 * tell a correction from a no-op, call this instead of updating the rows
 * yourself, not after.
 *
 * The single-row edit (PATCH /api/transactions/[id]) and MCP
 * update_transaction call `confirmCategories` directly with the user's client
 * and do not go through here, so a correction is learnt exactly once.
 */
import type PocketBase from "pocketbase";

import type { CorrectionResult, Id } from "@/shared/types";

import { learnFromCorrection } from "./ai/feedback";

export async function onUserCategorized(
  trackerId: Id,
  transactionIds: readonly Id[],
  category: string,
  opts: { pb?: PocketBase; userId?: Id | null } = {},
): Promise<CorrectionResult> {
  return learnFromCorrection(trackerId, transactionIds, category, opts.pb, opts.userId ?? null);
}
