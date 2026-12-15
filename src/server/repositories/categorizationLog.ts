/**
 * The AI categorization log: what the model suggested for each transaction,
 * and whether the user kept it. Written only with the superuser client.
 */
import type PocketBase from "pocketbase";

import type { Id } from "@/shared/types";

import { orNull } from "../db/errors";
import { and, chunkIds, f, inList } from "../db/filter";

export interface CategorizationEntry {
  transactionId: Id;
  aiCategory: string;
  aiConfidence: number | null;
  aiReason: string | null;
  aiMerchantSuggestion: string | null;
  aiModel: string | null;
  userCorrectedCategory: string | null;
  created: string;
}

interface CategorizationRecord {
  id: string;
  tracker: string;
  transaction: string;
  ai_category: string;
  ai_confidence: number;
  ai_reason: string;
  ai_merchant_suggestion: string;
  ai_model: string;
  user_corrected_category: string;
  created: string;
}

const COLLECTION = "categorization_log";

const toEntry = (r: CategorizationRecord): CategorizationEntry => ({
  transactionId: r.transaction,
  aiCategory: r.ai_category,
  aiConfidence: typeof r.ai_confidence === "number" ? r.ai_confidence : null,
  aiReason: r.ai_reason || null,
  aiMerchantSuggestion: r.ai_merchant_suggestion || null,
  aiModel: r.ai_model || null,
  userCorrectedCategory: r.user_corrected_category || null,
  created: r.created,
});

export async function listForTracker(
  pb: PocketBase,
  trackerId: Id,
  opts: { since?: string } = {},
): Promise<CategorizationEntry[]> {
  const rows = await pb.collection(COLLECTION).getFullList<CategorizationRecord>({
    filter: and(
      f("tracker = {:tracker}", { tracker: trackerId }),
      opts.since ? f("created >= {:since}", { since: opts.since }) : null,
    ),
    sort: "-created",
    batch: 500,
  });
  return rows.map(toEntry);
}

export async function listForTransactions(
  pb: PocketBase,
  transactionIds: readonly Id[],
): Promise<Map<Id, CategorizationEntry>> {
  const out = new Map<Id, CategorizationEntry>();
  // Chunked: one OR clause per id would overflow the filter length limit.
  for (const batch of chunkIds(transactionIds)) {
    const rows = await pb.collection(COLLECTION).getFullList<CategorizationRecord>({
      filter: inList("transaction", batch),
      batch: 500,
    });
    for (const r of rows) out.set(r.transaction, toEntry(r));
  }
  return out;
}

export async function findByTransaction(
  adminPb: PocketBase,
  transactionId: Id,
): Promise<(CategorizationEntry & { id: Id }) | null> {
  const rec = await orNull(
    adminPb
      .collection(COLLECTION)
      .getFirstListItem<CategorizationRecord>(
        f("transaction = {:transaction}", { transaction: transactionId }),
      ),
  );
  return rec ? { ...toEntry(rec), id: rec.id } : null;
}

/** First write wins: an existing entry keeps the AI's original prediction so
 *  accuracy statistics are not overwritten by a later re-run. */
export async function record(
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  entry: Omit<CategorizationEntry, "created">,
): Promise<void> {
  if (await findByTransaction(adminPb, entry.transactionId)) return;
  await adminPb.collection(COLLECTION).create({
    tracker: trackerId,
    transaction: entry.transactionId,
    user: userId,
    ai_category: entry.aiCategory,
    ai_confidence: entry.aiConfidence ?? 0,
    ai_reason: entry.aiReason ?? "",
    ai_merchant_suggestion: entry.aiMerchantSuggestion ?? "",
    ai_model: entry.aiModel ?? "",
    user_corrected_category: entry.userCorrectedCategory ?? "",
  });
}

/** Records that the user overrode the AI, which is what feeds accuracy. */
export async function recordCorrection(
  adminPb: PocketBase,
  transactionId: Id,
  correctedCategory: string,
): Promise<void> {
  const existing = await findByTransaction(adminPb, transactionId);
  if (!existing) return;
  await adminPb
    .collection(COLLECTION)
    .update(existing.id, { user_corrected_category: correctedCategory });
}
