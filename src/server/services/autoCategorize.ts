/**
 * Picks a merchant and a category for transactions that are about to be
 * created without a human choosing either: rows synced from a bank, or an
 * expense Claude adds through MCP without naming a category.
 *
 * Order of precedence, most trusted first:
 *
 * 1. How this tracker categorized the same merchant before. A user who once
 *    filed "Billa" under food expects the next Billa row to land there too.
 * 2. The AI categorizer, when the tracker has it switched on.
 * 3. The merchant's own default category.
 * 4. Keyword rules on the description.
 * 5. "other".
 */
import type PocketBase from "pocketbase";

import { isValidCategory } from "@/lib/categories";
import { suggestCategory } from "@/lib/matching-score";
import type { CategorySource, DateString, Id, TransactionType } from "@/shared/types";

import { trackerSettings } from "../repositories/misc";
import * as transactionsRepo from "../repositories/transactions";
import { categorizeRawTransactions } from "./ai/categorize";
import { lookupOrCreateMerchant, type MerchantResult } from "./merchants/resolution";

export interface UncategorizedRow {
  type: TransactionType;
  description: string;
  amount: number;
  date: DateString;
}

export interface CategoryPick {
  category: string;
  categorySource: CategorySource;
  merchantId: Id | null;
}

/** How many past rows of a merchant are consulted for its usual category. */
const HISTORY_SAMPLE = 20;

/** The AI categorizer accepts this many rows per call. */
const AI_CHUNK = 100;

/** The category this tracker most often used for a merchant, per direction. */
async function historicalCategory(
  pb: PocketBase,
  trackerId: Id,
  merchantId: Id,
  type: TransactionType,
): Promise<string | null> {
  const recent = await transactionsRepo.list(
    pb,
    { trackerId, merchantId, type },
    { perPage: HISTORY_SAMPLE, expand: false },
  );
  if (!recent.items.length) return null;

  const tally = new Map<string, number>();
  for (const t of recent.items) {
    // A hand-picked category is a stronger signal than a guessed one.
    const weight = t.categorySource === "manual" ? 3 : 1;
    tally.set(t.category, (tally.get(t.category) ?? 0) + weight);
  }
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

export async function categorizeNewRows(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  rows: readonly UncategorizedRow[],
): Promise<CategoryPick[]> {
  if (!rows.length) return [];

  const merchants: Array<MerchantResult | null> = [];
  for (const row of rows) merchants.push(await lookupOrCreateMerchant(adminPb, row.description));

  const history = new Map<string, string | null>();
  for (let i = 0; i < rows.length; i++) {
    const merchant = merchants[i];
    if (!merchant) continue;
    const key = `${merchant.id}:${rows[i]!.type}`;
    if (!history.has(key)) {
      history.set(key, await historicalCategory(pb, trackerId, merchant.id, rows[i]!.type));
    }
  }

  // Only rows history could not settle are worth an AI call.
  const needsAi = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row, index }) => {
      const m = merchants[index];
      return !(m && history.get(`${m.id}:${row.type}`));
    });

  const ai = new Map<number, string>();
  const settings = await trackerSettings.get(adminPb, trackerId);
  if (settings.aiEnabled && needsAi.length) {
    for (let start = 0; start < needsAi.length; start += AI_CHUNK) {
      const chunk = needsAi.slice(start, start + AI_CHUNK);
      try {
        const results = await categorizeRawTransactions(
          pb,
          adminPb,
          trackerId,
          chunk.map(({ row }) => row),
        );
        for (const r of results) {
          // Keyword fallbacks come back from the AI path with low confidence;
          // only keep answers the model actually gave.
          if (r.confidence >= 0.6) ai.set(chunk[r.index]!.index, r.category);
        }
      } catch (err) {
        console.error("[auto-categorize] AI categorization failed:", err);
      }
    }
  }

  return rows.map((row, index): CategoryPick => {
    const merchant = merchants[index] ?? null;
    const merchantId = merchant?.id ?? null;

    const past = merchant ? history.get(`${merchant.id}:${row.type}`) : null;
    if (past) return { category: past, categorySource: "merchant", merchantId };

    const fromAi = ai.get(index);
    if (fromAi) return { category: fromAi, categorySource: "ai", merchantId };

    const merchantCategory = merchant?.category?.toLowerCase();
    if (merchantCategory && isValidCategory(merchantCategory, row.type)) {
      return { category: merchantCategory, categorySource: "merchant", merchantId };
    }

    const keyword = suggestCategory(row.description, row.type === "income");
    return { category: keyword ?? "other", categorySource: "keyword", merchantId };
  });
}
