/**
 * Everything the categorization pipeline reads and writes: the rows it
 * categorizes, the confirmed rows it learns from and the per-tracker rules.
 * The decision log lives in `./categorizationLog`.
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
  Id,
  TransactionType,
} from "@/shared/types";

import { isUniqueViolation } from "../db/errors";
import { and, chunkIds, f, inList, or } from "../db/filter";
import { notHiddenFrom, viewerOf } from "../db/surprise";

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
  expand?: { account?: { name: string } };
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
  /** Only on rows read with their account expanded (getRows, pageRows). */
  accountName: string | null;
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
  accountName: r.expand?.account?.name || null,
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
      expand: "account",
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
    expand: "account",
  });
  return { rows: res.items.map(toRow), totalPages: res.totalPages, total: res.totalItems };
}

/** Unconfirmed rows still to sort out: filed under "other" or marked for review.
 *  Shown to the user as is, so another member's surprise is left out. */
export async function listOpen(pb: PocketBase, trackerId: Id): Promise<CategorizationRow[]> {
  const open = or(
    f("category = {:other}", { other: "other" }),
    f("category_status = {:review}", { review: "review" }),
  );
  const rows = await pb.collection("transactions").getFullList<RowRecord>({
    filter: and(byTracker(trackerId), UNCONFIRMED, open, notHiddenFrom(viewerOf(pb), "user")),
    sort: "-transaction_date",
    batch: 500,
  });
  return rows.map(toRow);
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
