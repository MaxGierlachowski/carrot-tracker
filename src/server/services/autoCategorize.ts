/**
 * Picks a merchant and a category for transactions that are about to be
 * created without a human choosing either: rows synced from a bank, or an
 * expense Claude adds through MCP without naming a category.
 *
 * A thin adapter over the categorization pipeline (services/ai/pipeline.ts),
 * so these rows are categorized exactly like everything else: the tracker's
 * rules, then its history for the merchant, then the AI, then the brand
 * table, then keywords.
 */
import type PocketBase from "pocketbase";

import type {
  AiStatus,
  CategorySource,
  CategoryStatus,
  DateString,
  Id,
  TransactionType,
} from "@/shared/types";

import { categorizeNew, type Decision, logNewRows } from "./ai/pipeline";

export interface UncategorizedRow {
  type: TransactionType;
  description: string;
  amount: number;
  date: DateString;
  /** The bank's remittance text (Verwendungszweck), when there is one. */
  remittance?: string | null;
}

export interface CategoryPick {
  category: string;
  categorySource: CategorySource;
  categoryStatus: CategoryStatus;
  merchantId: Id | null;
  /** Pass to `logCategoryPicks` once the row exists. */
  decision: Decision;
}

export async function categorizeNewRows(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  rows: readonly UncategorizedRow[],
): Promise<CategoryPick[]> {
  return (await categorizeNewRowsWithStatus(pb, adminPb, trackerId, rows)).picks;
}

/** As `categorizeNewRows`, also saying whether the AI worked. */
export async function categorizeNewRowsWithStatus(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  rows: readonly UncategorizedRow[],
  opts: { linkMerchants?: boolean } = {},
): Promise<{ picks: CategoryPick[]; aiStatus: AiStatus }> {
  return categorizeNew(
    pb,
    adminPb,
    trackerId,
    rows.map((r, i) => ({
      ref: String(i),
      type: r.type,
      description: r.description,
      remittance: r.remittance,
      amount: r.amount,
      date: r.date,
    })),
    opts,
  );
}

/**
 * Records the picks in the categorization log once the rows exist, so AI
 * accuracy covers synced rows too. Superuser client.
 */
export async function logCategoryPicks(
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  created: ReadonlyArray<{ transactionId: Id; pick: CategoryPick }>,
): Promise<void> {
  await logNewRows(
    adminPb,
    trackerId,
    userId,
    created.map((c) => ({ transactionId: c.transactionId, decision: c.pick.decision })),
  );
}
