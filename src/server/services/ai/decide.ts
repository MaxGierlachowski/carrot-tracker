/**
 * The deterministic layers of the categorization pipeline, free of any I/O.
 *
 * Shared by the live pipeline and the offline evaluation, so what the
 * evaluation measures is exactly what runs. In order of trust:
 *
 * 1. rule     -- the user corrected this merchant before and the app learned it.
 * 2. history  -- a vote over this tracker's confirmed rows of the merchant.
 * 3. ai       -- the model (lives in llm.ts; this module only turns its
 *                answer into a decision).
 * 4. brand    -- the curated brand table's default category.
 * 5. keyword  -- German/English keywords.
 * 6. fallback -- "other", flagged for review.
 */
import { suggestCategory } from "@/lib/matching-score";
import {
  identifyMerchant,
  type MerchantIdentity,
  setSimilarity,
  trigramSet,
} from "@/lib/merchantKey";
import type {
  CategorySource,
  CategoryStatus,
  DecisionSource,
  TransactionType,
} from "@/shared/types";

/** Below this, an automatic category is shown as "needs review". */
export const REVIEW_THRESHOLD = 0.8;

export interface PipelineRow {
  /** The transaction id, or any caller-chosen reference for unsaved rows. */
  ref: string;
  type: TransactionType;
  description: string;
  remittance?: string | null;
  amount: number;
  /** Booking date and account name: context for the model, never matched on. */
  date?: string | null;
  account?: string | null;
}

export interface PreparedRow extends PipelineRow {
  merchant: MerchantIdentity;
}

export interface Decision {
  ref: string;
  category: string;
  source: DecisionSource;
  confidence: number;
  status: CategoryStatus;
  categorySource: CategorySource;
  reason: string;
  merchant: MerchantIdentity;
  /** The model that decided, for `ai` decisions. */
  model?: string | null;
}

export interface TrackerCategory {
  name: string;
  type: TransactionType;
  description?: string | null;
}

/** What a tracker taught or did before: the input to rules and history. */
export interface ConfirmedRow {
  ref: string;
  type: TransactionType;
  description: string;
  remittance?: string | null;
  category: string;
}

export interface RuleLike {
  type: TransactionType;
  merchantKey: string;
  category: string;
}

/** The coarser `category_source` column for each pipeline source. */
const SOURCE_TO_COLUMN: Record<DecisionSource, CategorySource> = {
  rule: "manual",
  history: "merchant",
  ai: "ai",
  brand: "merchant",
  keyword: "keyword",
  fallback: "keyword",
};

/** The merchant of a row: from the counterparty, or the remittance text when
 *  the counterparty says nothing usable. */
export function prepare(row: PipelineRow): PreparedRow {
  let merchant = identifyMerchant(row.description);
  if (!merchant.key && row.remittance) {
    const fromRemittance = identifyMerchant(row.remittance);
    if (fromRemittance.key) merchant = fromRemittance;
  }
  return { ...row, merchant };
}

export function decision(
  row: PreparedRow,
  source: DecisionSource,
  category: string,
  confidence: number,
  reason: string,
): Decision {
  const isUserMade = source === "rule";
  return {
    ref: row.ref,
    category,
    source,
    confidence,
    status: isUserMade ? "confirmed" : confidence >= REVIEW_THRESHOLD ? "suggested" : "review",
    categorySource: SOURCE_TO_COLUMN[source],
    reason,
    merchant: row.merchant,
  };
}

const slot = (type: TransactionType, key: string) => `${type}:${key}`;

// --------------------------------------------------------------- 1. rules

export type RuleIndex = Map<string, string>;

export function indexRules(rules: readonly RuleLike[]): RuleIndex {
  return new Map(rules.map((r) => [slot(r.type, r.merchantKey), r.category]));
}

export function byRule(row: PreparedRow, rules: RuleIndex, valid: CategoryIndex): Decision | null {
  if (!row.merchant.key) return null;
  const category = rules.get(slot(row.type, row.merchant.key));
  if (!category || !valid.has(row.type, category)) return null;
  return decision(row, "rule", category, 1, `Rule for ${row.merchant.name}`);
}

// ------------------------------------------------------------- 2. history

/** Per (type, merchant key): how often each category was confirmed. */
export type HistoryIndex = Map<string, Map<string, number>>;

export function indexHistory(rows: readonly ConfirmedRow[]): HistoryIndex {
  const index: HistoryIndex = new Map();
  for (const r of rows) {
    const key = prepare({ ...r, amount: 0 }).merchant.key;
    if (!key) continue;
    const votes = index.get(slot(r.type, key)) ?? new Map<string, number>();
    votes.set(r.category, (votes.get(r.category) ?? 0) + 1);
    index.set(slot(r.type, key), votes);
  }
  return index;
}

/**
 * The winning category of a vote and how sure it is. One agreeing row gives
 * 0.85, two 0.9, four or more 0.98; a split vote scales down with the share,
 * so a merchant filed half under food and half under shopping lands in review.
 */
export function vote(
  votes: ReadonlyMap<string, number>,
): { category: string; confidence: number } | null {
  let total = 0;
  let best: [string, number] | null = null;
  for (const [category, count] of votes) {
    if (count <= 0) continue;
    total += count;
    if (!best || count > best[1]) best = [category, count];
  }
  if (!best || !total) return null;
  const share = best[1] / total;
  const support = Math.min(0.98, 0.8 + 0.05 * total);
  return { category: best[0], confidence: Math.round(share * support * 100) / 100 };
}

export function byHistory(
  row: PreparedRow,
  history: HistoryIndex,
  valid: CategoryIndex,
): Decision | null {
  if (!row.merchant.key) return null;
  const votes = history.get(slot(row.type, row.merchant.key));
  const won = votes ? vote(votes) : null;
  if (!won || !valid.has(row.type, won.category)) return null;
  return decision(
    row,
    "history",
    won.category,
    won.confidence,
    `Earlier ${row.merchant.name} rows`,
  );
}

// ------------------------------------------------- 4. brand, 5. keyword, 6.

export function byBrand(row: PreparedRow, valid: CategoryIndex): Decision | null {
  const hint = row.merchant.brand?.category;
  if (!hint || !valid.has(row.type, hint)) return null;
  return decision(row, "brand", hint, 0.85, `${row.merchant.name} is usually ${hint}`);
}

export function byKeyword(row: PreparedRow, valid: CategoryIndex): Decision | null {
  const text = [row.description, row.remittance].filter(Boolean).join(" ");
  const hit = suggestCategory(text, row.type === "income");
  if (!hit || !valid.has(row.type, hit)) return null;
  return decision(row, "keyword", hit, 0.6, "Keyword match");
}

export function byFallback(row: PreparedRow, reason = "Nothing matched"): Decision {
  return decision(row, "fallback", "other", 0, reason);
}

/** Layers 4 to 6: what a row gets when no model answers for it. */
export function withoutAi(row: PreparedRow, valid: CategoryIndex, reason?: string): Decision {
  return byBrand(row, valid) ?? byKeyword(row, valid) ?? byFallback(row, reason);
}

/**
 * "other" is the last resort: when the AI settled on it but the brand table or
 * a keyword knows better, that guess wins, flagged for review.
 */
export function avoidOther(ai: Decision, row: PreparedRow, valid: CategoryIndex): Decision {
  if (ai.category !== "other") return ai;
  const better = byBrand(row, valid) ?? byKeyword(row, valid);
  return better ? { ...better, status: "review" } : ai;
}

// -------------------------------------------------------------- categories

/** Which category names exist for each type in this tracker. */
export class CategoryIndex {
  private readonly names: Set<string>;

  constructor(readonly categories: readonly TrackerCategory[]) {
    this.names = new Set(categories.map((c) => slot(c.type, c.name.toLowerCase())));
    // "other" is the universal fallback, even in a tracker that deleted it.
    this.names.add(slot("expense", "other"));
    this.names.add(slot("income", "other"));
  }

  has(type: TransactionType, name: string): boolean {
    return this.names.has(slot(type, name.toLowerCase()));
  }
}

// ---------------------------------------------------------- AI examples

interface ExampleCandidate {
  type: TransactionType;
  key: string;
  description: string;
  category: string;
  grams: Set<string>;
}

/**
 * Picks the few-shot examples for a batch: the tracker's confirmed rows whose
 * merchant matches or resembles the rows being asked about. Never the model's
 * own unconfirmed guesses.
 */
export class ExamplePicker {
  private readonly candidates: ExampleCandidate[];

  constructor(confirmed: readonly ConfirmedRow[]) {
    const seen = new Set<string>();
    this.candidates = [];
    for (const r of confirmed) {
      const key = prepare({ ...r, amount: 0 }).merchant.key;
      const id = `${r.type}:${key || r.description}:${r.category}`;
      if (seen.has(id)) continue;
      seen.add(id);
      this.candidates.push({
        type: r.type,
        key,
        description: r.description,
        category: r.category,
        grams: trigramSet(key || r.description),
      });
    }
  }

  pick(
    rows: readonly PreparedRow[],
    perRow = 3,
    max = 40,
    minSimilarity = 0.3,
  ): Array<{ type: TransactionType; description: string; category: string }> {
    const chosen = new Map<ExampleCandidate, number>();
    for (const row of rows) {
      const grams = trigramSet(row.merchant.key || row.description);
      const scored = this.candidates
        .filter((c) => c.type === row.type)
        .map((c) => ({
          c,
          score: row.merchant.key && c.key === row.merchant.key ? 2 : setSimilarity(grams, c.grams),
        }))
        .filter((s) => s.score >= minSimilarity)
        .sort((a, b) => b.score - a.score)
        .slice(0, perRow);
      for (const s of scored) chosen.set(s.c, Math.max(chosen.get(s.c) ?? 0, s.score));
    }
    return [...chosen.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, max)
      .map(([c]) => ({ type: c.type, description: c.description, category: c.category }));
  }
}
