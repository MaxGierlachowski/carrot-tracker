/**
 * The categorization log: what the pipeline decided for each transaction
 * (rule, history, brand, AI, keyword or fallback), and whether the user later
 * corrected it. AI accuracy is computed from it.
 *
 * Writes go through the superuser client and are only made after the caller's
 * membership was checked; members may read their tracker's entries.
 */
import type PocketBase from "pocketbase";

import type { DecisionSource, Id } from "@/shared/types";

import { and, chunkIds, f, inList } from "../db/filter";

const COLLECTION = "categorization_log";
const BATCH = 200;

interface LogRecord {
  id: string;
  tracker: string;
  transaction: string;
  ai_category: string;
  ai_confidence: number;
  ai_reason: string;
  ai_merchant_suggestion: string;
  ai_model: string;
  user_corrected_category: string;
  source: DecisionSource | "";
  merchant_key: string;
  created: string;
}

export interface LoggedDecision {
  transactionId: Id;
  category: string;
  confidence: number;
  reason: string;
  merchantName: string | null;
  model: string | null;
  source: DecisionSource;
  merchantKey: string;
}

export interface LogEntry {
  id: Id;
  transactionId: Id;
  category: string;
  confidence: number | null;
  reason: string | null;
  model: string | null;
  correctedCategory: string | null;
  /** Null on entries written before the source was recorded. */
  source: DecisionSource | null;
  created: string;
}

export interface Correction {
  transactionId: Id;
  userId: Id;
  previousCategory: string;
  previousSource: DecisionSource;
  correctedCategory: string;
}

const toLogEntry = (r: LogRecord): LogEntry => ({
  id: r.id,
  transactionId: r.transaction,
  category: r.ai_category,
  confidence: typeof r.ai_confidence === "number" ? r.ai_confidence : null,
  reason: r.ai_reason || null,
  model: r.ai_model || null,
  correctedCategory: r.user_corrected_category || null,
  source: r.source || null,
  created: r.created,
});

/** Entries by transaction id. Chunked: one OR clause per id would overflow the filter limit. */
export async function forTransactions(
  pb: PocketBase,
  ids: readonly Id[],
): Promise<Map<Id, LogEntry>> {
  const out = new Map<Id, LogEntry>();
  for (const chunk of chunkIds(ids)) {
    if (!chunk.length) continue;
    const rows = await pb.collection(COLLECTION).getFullList<LogRecord>({
      filter: inList("transaction", chunk),
      batch: 500,
    });
    for (const r of rows) out.set(r.transaction, toLogEntry(r));
  }
  return out;
}

export async function listForTracker(
  pb: PocketBase,
  trackerId: Id,
  since?: string,
): Promise<LogEntry[]> {
  const rows = await pb.collection(COLLECTION).getFullList<LogRecord>({
    filter: and(
      f("tracker = {:tracker}", { tracker: trackerId }),
      since ? f("created >= {:since}", { since }) : null,
    ),
    sort: "-created",
    batch: 500,
  });
  return rows.map(toLogEntry);
}

/**
 * Records what was decided for each row. An entry the user already
 * corrected is left alone, so re-running cannot erase a miss; an
 * uncorrected one is replaced by the newest decision, which is the one the
 * user sees and may correct next.
 */
export async function record(
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  decisions: readonly LoggedDecision[],
): Promise<void> {
  if (!decisions.length) return;
  const existing = await forTransactions(
    adminPb,
    decisions.map((d) => d.transactionId),
  );

  for (const chunk of chunkIds(decisions, BATCH)) {
    const batch = adminPb.createBatch();
    let queued = 0;
    for (const d of chunk) {
      const body = {
        ai_category: d.category,
        ai_confidence: Math.min(1, Math.max(0, d.confidence)),
        ai_reason: d.reason.slice(0, 2000),
        ai_merchant_suggestion: (d.merchantName ?? "").slice(0, 255),
        ai_model: d.model ?? "",
        source: d.source,
        merchant_key: d.merchantKey.slice(0, 255),
      };
      const prior = existing.get(d.transactionId);
      if (prior?.correctedCategory) continue;
      if (prior) batch.collection(COLLECTION).update(prior.id, body);
      else
        batch.collection(COLLECTION).create({
          ...body,
          tracker: trackerId,
          transaction: d.transactionId,
          user: userId,
        });
      queued++;
    }
    if (queued) await batch.send();
  }
}

/**
 * Marks rows as corrected by the user. A row with no entry yet (created by
 * a bank sync before logging existed, say) gets one describing what it was
 * before the correction, so the miss still counts.
 */
export async function recordCorrections(
  adminPb: PocketBase,
  trackerId: Id,
  corrections: readonly Correction[],
): Promise<void> {
  if (!corrections.length) return;
  const existing = await forTransactions(
    adminPb,
    corrections.map((c) => c.transactionId),
  );
  for (const chunk of chunkIds(corrections, BATCH)) {
    const batch = adminPb.createBatch();
    for (const c of chunk) {
      const prior = existing.get(c.transactionId);
      if (prior) {
        batch
          .collection(COLLECTION)
          .update(prior.id, { user_corrected_category: c.correctedCategory });
      } else {
        batch.collection(COLLECTION).create({
          tracker: trackerId,
          transaction: c.transactionId,
          user: c.userId,
          ai_category: c.previousCategory,
          source: c.previousSource,
          user_corrected_category: c.correctedCategory,
        });
      }
    }
    await batch.send();
  }
}
