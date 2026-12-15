/**
 * Learning from the user. Whenever a user sets or accepts a category -- an
 * edit in the UI, MCP update_transaction, a bulk change, accepting a
 * suggestion -- the rows become confirmed and the tracker learns a rule
 * "this merchant -> this category", which the pipeline applies first from
 * then on.
 *
 * Marketplaces and wallets (Amazon, PayPal, ...) sell everything, so one
 * correction there teaches no rule; merchant history still votes on them.
 */
import type PocketBase from "pocketbase";

import { getAdminPb } from "@/server/db/pb";
import type {
  ApplySimilarResponse,
  CategorySource,
  CorrectionResult,
  DecisionSource,
  Id,
} from "@/shared/types";

import * as categoriesRepo from "../../repositories/categories";
import * as repo from "../../repositories/categorization";
import * as decisionLog from "../../repositories/categorizationLog";
import { prepare } from "./decide";

/** Best guess of the pipeline source behind a row with no log entry. */
const PREVIOUS_SOURCE: Record<CategorySource, DecisionSource> = {
  ai: "ai",
  keyword: "keyword",
  merchant: "brand",
  // A user changing their own mind is not a miss; never logged.
  manual: "rule",
};

const merchantOf = (row: repo.CategorizationRow) =>
  prepare({ ref: row.id, ...row, remittance: row.remittance }).merchant;

/**
 * Confirms each row with its given category: writes the category (source
 * `manual` when it changed), marks the row confirmed, learns a rule for its
 * merchant and records corrections of automatic categories in the log.
 *
 * `pb` must be scoped to the tracker (the user's client) or be the superuser
 * client after the caller checked membership; rows outside the tracker are
 * ignored either way.
 */
export async function confirmCategories(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  changes: ReadonlyArray<{ id: Id; category: string }>,
  userId: Id | null = null,
): Promise<CorrectionResult> {
  const wanted = new Map(changes.map((c) => [c.id, c.category.trim().toLowerCase()]));
  const rows = await repo.getRows(pb, trackerId, [...wanted.keys()]);

  const writes: repo.CategoryWrite[] = [];
  const corrections: decisionLog.Correction[] = [];
  const rules = new Map<
    string,
    { type: repo.CategorizationRow["type"]; merchantKey: string; category: string }
  >();

  for (const row of rows) {
    const category = wanted.get(row.id)!;
    const changed = row.category.toLowerCase() !== category;
    writes.push({
      id: row.id,
      category,
      categorySource: changed ? "manual" : row.categorySource,
      categoryStatus: "confirmed",
    });
    if (changed && row.categorySource !== "manual") {
      corrections.push({
        transactionId: row.id,
        userId: userId ?? row.userId,
        previousCategory: row.category,
        previousSource: PREVIOUS_SOURCE[row.categorySource] ?? "fallback",
        correctedCategory: category,
      });
    }
    const merchant = merchantOf(row);
    if (merchant.key && !merchant.brand?.mixed) {
      rules.set(`${row.type}:${merchant.key}`, {
        type: row.type,
        merchantKey: merchant.key,
        category,
      });
    }
  }

  await repo.writeRows(pb, writes);
  for (const rule of rules.values()) await repo.rules.upsert(pb, trackerId, userId, rule);
  await decisionLog.recordCorrections(adminPb, trackerId, corrections);

  return {
    confirmed: rows.map((r) => r.id),
    rules: [...rules.values()].map((r) => r.merchantKey),
  };
}

/**
 * The hook for "the user set these rows to this category", for the bulk
 * endpoint and any other caller without a request-scoped client.
 *
 * `category` is a category name, or the id of one of the tracker's
 * categories. The superuser client is used unless `pb` is given, so callers
 * must have checked membership of `trackerId` first; rows of other trackers
 * are never touched.
 */
export async function learnFromCorrection(
  trackerId: Id,
  transactionIds: readonly Id[],
  category: string,
  pb?: PocketBase,
  userId: Id | null = null,
): Promise<CorrectionResult> {
  const adminPb = await getAdminPb();
  const client = pb ?? adminPb;
  const name = await categoryName(client, trackerId, category);
  return confirmCategories(
    client,
    adminPb,
    trackerId,
    transactionIds.map((id) => ({ id, category: name })),
    userId,
  );
}

async function categoryName(pb: PocketBase, trackerId: Id, value: string): Promise<string> {
  if (!/^[a-z0-9]{15}$/.test(value)) return value;
  const byId = (await categoriesRepo.listForTracker(pb, trackerId)).find((c) => c.id === value);
  return byId?.name ?? value;
}

/** Accepting suggestions: confirms each row with the category it has. */
export async function acceptSuggestions(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  ids: readonly Id[],
): Promise<CorrectionResult> {
  const rows = await repo.getRows(pb, trackerId, ids);
  return confirmCategories(
    pb,
    adminPb,
    trackerId,
    rows.map((r) => ({ id: r.id, category: r.category })),
    userId,
  );
}

/**
 * After a correction: gives every unconfirmed row of the same merchant and
 * direction the corrected row's category, as confirmed rule rows. With
 * `dryRun` only counts them, so the UI can ask first. Null when the row is
 * not in the tracker.
 */
export async function applyToSimilar(
  pb: PocketBase,
  trackerId: Id,
  transactionId: Id,
  dryRun: boolean,
  userId: Id | null = null,
): Promise<ApplySimilarResponse | null> {
  const [source] = await repo.getRows(pb, trackerId, [transactionId]);
  if (!source) return null;

  const merchant = merchantOf(source);
  const result: ApplySimilarResponse = {
    merchantKey: merchant.key,
    category: source.category,
    count: 0,
    ids: [],
    dryRun,
  };
  if (!merchant.key) return result;

  const similar = (await repo.listByType(pb, trackerId, source.type)).filter(
    (r) => r.id !== source.id && !repo.isConfirmed(r) && merchantOf(r).key === merchant.key,
  );
  result.ids = similar.map((r) => r.id);
  result.count = similar.length;
  if (dryRun || !similar.length) return result;

  await repo.writeRows(
    pb,
    similar.map((r) => ({
      id: r.id,
      category: source.category,
      categorySource: "manual" as const,
      categoryStatus: "confirmed" as const,
    })),
  );
  if (!merchant.brand?.mixed) {
    await repo.rules.upsert(pb, trackerId, userId, {
      type: source.type,
      merchantKey: merchant.key,
      category: source.category,
    });
  }
  return result;
}
