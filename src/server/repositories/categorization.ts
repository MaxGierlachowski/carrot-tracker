/**
 * Everything the categorization pipeline reads and writes: the rows it
 * categorizes, the confirmed rows it learns from, the per-tracker rules, and
 * the decision log.
 *
 * Kept apart from the transactions repository because it needs a different,
 * lighter view of a row (including the bank's remittance text, when the sync
 * stored one) and batched writes of category fields only.
 */
import type PocketBase from "pocketbase";

import type {
  CategoryRule,
  CategorySource,
  CategoryStatus,
  DecisionSource,
  Id,
  TransactionType,
} from "@/shared/types";

import { isUniqueViolation } from "../db/errors";
import { and, chunkIds, f, inList, or } from "../db/filter";

const BATCH = 200;

// ---------------------------------------------------------------- rows

interface RowRecord {
  id: string;
  tracker: string;
  user: string;
  type: TransactionType;
  description: string;
  /** Added by the bank sync; absent on older rows and older schemas. */
  remittance?: string;
  amount: number;
  category: string;
  category_source: CategorySource;
  category_status?: CategoryStatus | "";
  transaction_date: string;
  merchant: string;
}

/** A transaction as the pipeline sees it. */
export interface CategorizationRow {
  id: Id;
  userId: Id;
  type: TransactionType;
  description: string;
  remittance: string | null;
  amount: number;
  date: string;
  category: string;
  categorySource: CategorySource;
  categoryStatus: CategoryStatus;
  merchantId: Id | null;
}

function statusOf(r: RowRecord): CategoryStatus {
  if (r.category_status) return r.category_status;
  return r.category_source === "manual" ? "confirmed" : "suggested";
}

const toRow = (r: RowRecord): CategorizationRow => ({
  id: r.id,
  userId: r.user,
  type: r.type,
  description: r.description,
  remittance: r.remittance || null,
  amount: r.amount,
  date: r.transaction_date,
  category: r.category,
  categorySource: r.category_source,
  categoryStatus: statusOf(r),
  merchantId: r.merchant || null,
});

/** True for a row automatic categorization must never change. */
export function isConfirmed(row: Pick<CategorizationRow, "categorySource" | "categoryStatus">) {
  return row.categoryStatus === "confirmed" || row.categorySource === "manual";
}

const CONFIRMED = or(
  f("category_source = {:m}", { m: "manual" }),
  f("category_status = {:c}", { c: "confirmed" }),
);

const UNCONFIRMED = and(
  f("category_source != {:m}", { m: "manual" }),
  f("category_status != {:c}", { c: "confirmed" }),
);

const byTracker = (trackerId: Id) => f("tracker = {:tracker}", { tracker: trackerId });

/** These rows, limited to the tracker. Missing or foreign ids are left out. */
export async function getRows(
  pb: PocketBase,
  trackerId: Id,
  ids: readonly Id[],
): Promise<CategorizationRow[]> {
  const out: CategorizationRow[] = [];
  for (const chunk of chunkIds(ids)) {
    if (!chunk.length) continue;
    const rows = await pb.collection("transactions").getFullList<RowRecord>({
      filter: and(byTracker(trackerId), inList("id", chunk)),
      batch: 500,
    });
    out.push(...rows.map(toRow));
  }
  return out;
}

/** One page of the tracker's rows, oldest first, for chunked whole-tracker jobs. */
export async function pageRows(
  pb: PocketBase,
  trackerId: Id,
  page: number,
  perPage: number,
  opts: { unconfirmedOnly?: boolean } = {},
): Promise<{ rows: CategorizationRow[]; totalPages: number; total: number }> {
  const res = await pb.collection("transactions").getList<RowRecord>(page, perPage, {
    filter: and(byTracker(trackerId), opts.unconfirmedOnly ? UNCONFIRMED : null),
    sort: "created,id",
  });
  return { rows: res.items.map(toRow), totalPages: res.totalPages, total: res.totalItems };
}

/** Every row the user categorized themselves (or through a rule they taught). */
export async function listConfirmed(pb: PocketBase, trackerId: Id): Promise<CategorizationRow[]> {
  const rows = await pb.collection("transactions").getFullList<RowRecord>({
    filter: and(byTracker(trackerId), CONFIRMED),
    sort: "-transaction_date",
    batch: 500,
  });
  return rows.map(toRow);
}

/** Every row of one direction, for finding a merchant's other rows. */
export async function listByType(
  pb: PocketBase,
  trackerId: Id,
  type: TransactionType,
): Promise<CategorizationRow[]> {
  const rows = await pb.collection("transactions").getFullList<RowRecord>({
    filter: and(byTracker(trackerId), f("type = {:type}", { type })),
    batch: 500,
  });
  return rows.map(toRow);
}

export interface CategoryWrite {
  id: Id;
  category?: string;
  categorySource?: CategorySource;
  categoryStatus?: CategoryStatus;
  merchantId?: Id | null;
}

/** Writes category fields (and the merchant link) in batches. */
export async function writeRows(pb: PocketBase, writes: readonly CategoryWrite[]): Promise<void> {
  for (const chunk of chunkIds(writes, BATCH)) {
    if (!chunk.length) continue;
    const batch = pb.createBatch();
    for (const w of chunk) {
      const body: Record<string, unknown> = {};
      if (w.category !== undefined) body.category = w.category;
      if (w.categorySource !== undefined) body.category_source = w.categorySource;
      if (w.categoryStatus !== undefined) body.category_status = w.categoryStatus;
      if (w.merchantId !== undefined) body.merchant = w.merchantId ?? "";
      batch.collection("transactions").update(w.id, body);
    }
    await batch.send();
  }
}

// ---------------------------------------------------------------- rules

interface RuleRecord {
  id: string;
  tracker: string;
  type: TransactionType;
  merchant_key: string;
  category: string;
  updated: string;
}

const toRule = (r: RuleRecord): CategoryRule => ({
  id: r.id,
  type: r.type,
  merchantKey: r.merchant_key,
  category: r.category,
  updated: r.updated,
});

export const rules = {
  async list(pb: PocketBase, trackerId: Id): Promise<CategoryRule[]> {
    const rows = await pb.collection("category_rules").getFullList<RuleRecord>({
      filter: byTracker(trackerId),
      sort: "merchant_key",
      batch: 500,
    });
    return rows.map(toRule);
  },

  /** A rule of this tracker, or null when it belongs elsewhere or is gone. */
  async get(pb: PocketBase, trackerId: Id, id: Id): Promise<CategoryRule | null> {
    try {
      const rec = await pb
        .collection("category_rules")
        .getFirstListItem<RuleRecord>(and(byTracker(trackerId), f("id = {:id}", { id })));
      return toRule(rec);
    } catch {
      return null;
    }
  },

  /** Creates or retargets one rule per (type, merchant key). */
  async upsert(
    pb: PocketBase,
    trackerId: Id,
    userId: Id | null,
    rule: { type: TransactionType; merchantKey: string; category: string },
  ): Promise<void> {
    const filter = and(
      byTracker(trackerId),
      f("type = {:type} && merchant_key = {:key}", { type: rule.type, key: rule.merchantKey }),
    );
    const find = async () => {
      try {
        return await pb.collection("category_rules").getFirstListItem<RuleRecord>(filter);
      } catch {
        return null;
      }
    };

    const existing = await find();
    if (existing) {
      if (existing.category !== rule.category) {
        await pb.collection("category_rules").update(existing.id, { category: rule.category });
      }
      return;
    }
    try {
      await pb.collection("category_rules").create({
        tracker: trackerId,
        type: rule.type,
        merchant_key: rule.merchantKey,
        category: rule.category,
        user: userId ?? "",
      });
    } catch (err) {
      // A concurrent correction created it first; take over its row.
      if (!isUniqueViolation(err)) throw err;
      const won = await find();
      if (won) await pb.collection("category_rules").update(won.id, { category: rule.category });
    }
  },

  async remove(pb: PocketBase, id: Id): Promise<void> {
    await pb.collection("category_rules").delete(id);
  },
};

// ---------------------------------------------------------- decision log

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

/** The log is superuser-written: every function here takes the admin client
 *  and is only called after the caller's membership was checked. */
export const decisionLog = {
  async forTransactions(adminPb: PocketBase, ids: readonly Id[]): Promise<Map<Id, LogEntry>> {
    const out = new Map<Id, LogEntry>();
    for (const chunk of chunkIds(ids)) {
      if (!chunk.length) continue;
      const rows = await adminPb.collection("categorization_log").getFullList<LogRecord>({
        filter: inList("transaction", chunk),
        batch: 500,
      });
      for (const r of rows) out.set(r.transaction, toLogEntry(r));
    }
    return out;
  },

  async listForTracker(pb: PocketBase, trackerId: Id, since?: string): Promise<LogEntry[]> {
    const rows = await pb.collection("categorization_log").getFullList<LogRecord>({
      filter: and(byTracker(trackerId), since ? f("created >= {:since}", { since }) : null),
      sort: "-created",
      batch: 500,
    });
    return rows.map(toLogEntry);
  },

  /**
   * Records what was decided for each row. An entry the user already
   * corrected is left alone, so re-running cannot erase a miss; an
   * uncorrected one is replaced by the newest decision, which is the one the
   * user sees and may correct next.
   */
  async record(
    adminPb: PocketBase,
    trackerId: Id,
    userId: Id,
    decisions: readonly LoggedDecision[],
  ): Promise<void> {
    if (!decisions.length) return;
    const existing = await this.forTransactions(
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
        if (prior) batch.collection("categorization_log").update(prior.id, body);
        else
          batch.collection("categorization_log").create({
            ...body,
            tracker: trackerId,
            transaction: d.transactionId,
            user: userId,
          });
        queued++;
      }
      if (queued) await batch.send();
    }
  },

  /**
   * Marks rows as corrected by the user. A row with no entry yet (created by
   * a bank sync, say) gets one describing what it was before the correction,
   * so the miss still counts.
   */
  async recordCorrections(
    adminPb: PocketBase,
    trackerId: Id,
    corrections: ReadonlyArray<{
      transactionId: Id;
      userId: Id;
      previousCategory: string;
      previousSource: DecisionSource;
      correctedCategory: string;
    }>,
  ): Promise<void> {
    if (!corrections.length) return;
    const existing = await this.forTransactions(
      adminPb,
      corrections.map((c) => c.transactionId),
    );
    for (const chunk of chunkIds(corrections, BATCH)) {
      const batch = adminPb.createBatch();
      for (const c of chunk) {
        const prior = existing.get(c.transactionId);
        if (prior) {
          batch
            .collection("categorization_log")
            .update(prior.id, { user_corrected_category: c.correctedCategory });
        } else {
          batch.collection("categorization_log").create({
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
  },
};
