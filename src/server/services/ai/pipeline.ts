/**
 * The one categorization pipeline. Every entry point goes through here: the
 * categorize and categorize-all routes, the statement upload preview, bank
 * sync and MCP (via autoCategorize.ts).
 *
 * Per row, first answer wins: rule, history, AI, brand, keyword, fallback
 * (see decide.ts). The AI is the tracker's chosen provider (see resolve.ts):
 * Jev with LiteLLM answering the rows Jev could not, or LiteLLM alone.
 * Confirmed rows -- the user's own choices -- are only re-categorized by a
 * fresh categorize-all the user asks for.
 */
import type PocketBase from "pocketbase";

import { badRequest } from "@/server/http";
import type { AiStatus, DecisionSource, Id } from "@/shared/types";

import * as categoriesRepo from "../../repositories/categories";
import * as repo from "../../repositories/categorization";
import * as decisionLog from "../../repositories/categorizationLog";
import * as transferLinks from "../../repositories/transferLinks";
import { type MerchantResult, resolveMerchants } from "../merchants/resolution";
import { getTrackerAi, type TrackerAi } from "./client";
import {
  avoidOther,
  byHistory,
  byRule,
  CategoryIndex,
  type Decision,
  ExamplePicker,
  type HistoryIndex,
  indexHistory,
  indexRules,
  type PipelineRow,
  prepare,
  type PreparedRow,
  type RuleIndex,
  withoutAi,
} from "./decide";
import { askJev } from "./jev";
import { type AiOutcome, askModel } from "./llm";

export type { Decision, PipelineRow };

/** What the pipeline knows about a tracker, loaded once per job. */
export interface Knowledge {
  categories: CategoryIndex;
  rules: RuleIndex;
  history: HistoryIndex;
  examples: ExamplePicker;
}

/**
 * The same tracker with nothing learned: no rules, no history, no examples.
 * A fresh run decides every row anew instead of repeating earlier choices.
 */
export async function loadBlankKnowledge(pb: PocketBase, trackerId: Id): Promise<Knowledge> {
  const categories = await categoriesRepo.listForTracker(pb, trackerId);
  return {
    categories: new CategoryIndex(categories),
    rules: indexRules([]),
    history: indexHistory([]),
    examples: new ExamplePicker([]),
  };
}

export async function loadKnowledge(pb: PocketBase, trackerId: Id): Promise<Knowledge> {
  const [categories, rules, confirmed] = await Promise.all([
    categoriesRepo.listForTracker(pb, trackerId),
    repo.rules.list(pb, trackerId),
    repo.listConfirmed(pb, trackerId),
  ]);
  const examples = confirmed.map((r) => ({
    ref: r.id,
    type: r.type,
    description: r.description,
    remittance: r.remittance,
    category: r.category,
  }));
  return {
    categories: new CategoryIndex(categories),
    rules: indexRules(rules),
    history: indexHistory(examples),
    examples: new ExamplePicker(examples),
  };
}

export interface PipelineResult {
  decisions: Decision[];
  aiStatus: AiStatus;
}

const canAsk = (ai: TrackerAi) => Boolean(ai.jev || ai.client);

/** Jev first when configured; LiteLLM for whatever is left, if it can run. */
async function askAi(
  ai: TrackerAi,
  rows: readonly PreparedRow[],
  knowledge: Knowledge,
): Promise<AiOutcome> {
  const litellm = (left: readonly PreparedRow[]) =>
    askModel(
      { client: ai.client!, model: ai.model, customInstructions: ai.customInstructions },
      left,
      knowledge.categories,
      knowledge.examples,
    );
  if (!ai.jev) return litellm(rows);

  const first = await askJev(ai.jev, rows, knowledge.categories, knowledge.examples);
  const left = rows.filter((r) => !first.decisions.has(r.ref));
  if (!left.length || !ai.client) return first;
  // The status reports the end result: rows LiteLLM saved count as answered.
  const second = await litellm(left);
  return { ...second, decisions: new Map([...first.decisions, ...second.decisions]) };
}

/** Decides a category for each row. Pure apart from the model call. */
export async function decide(
  knowledge: Knowledge,
  rows: readonly PipelineRow[],
  ai: TrackerAi,
): Promise<PipelineResult> {
  const prepared = rows.map(prepare);
  const settled = new Map<string, Decision>();
  const open = [];
  for (const row of prepared) {
    const d =
      byRule(row, knowledge.rules, knowledge.categories) ??
      byHistory(row, knowledge.history, knowledge.categories);
    if (d) settled.set(row.ref, d);
    else open.push(row);
  }

  let aiStatus: AiStatus = ai.status;
  if (canAsk(ai) && open.length) {
    const outcome = await askAi(ai, open, knowledge);
    aiStatus =
      outcome.failedBatches === outcome.batches
        ? "failed"
        : outcome.unanswered > 0
          ? "partial"
          : "ok";
    for (const row of open) {
      const answered = outcome.decisions.get(row.ref);
      if (answered) {
        settled.set(row.ref, avoidOther(answered, row, knowledge.categories));
        continue;
      }
      // The model was asked and gave nothing: whatever the row gets now is
      // a guess the user should look at.
      const guess = withoutAi(row, knowledge.categories, "AI unavailable");
      settled.set(row.ref, { ...guess, status: "review" });
    }
  } else {
    if (canAsk(ai)) aiStatus = "skipped";
    for (const row of open) settled.set(row.ref, withoutAi(row, knowledge.categories));
  }

  return { decisions: prepared.map((r) => settled.get(r.ref)!), aiStatus };
}

/** Combines the AI status of several chunks into one for the whole job. */
export function combineStatus(a: AiStatus, b: AiStatus): AiStatus {
  const rank: AiStatus[] = ["skipped", "ok", "partial", "failed"];
  if (!rank.includes(a)) return a;
  if (!rank.includes(b)) return b;
  if ((a === "failed" && b === "ok") || (a === "ok" && b === "failed")) return "partial";
  return rank.indexOf(a) >= rank.indexOf(b) ? a : b;
}

/** Merchant rows for the decisions, by merchant key. */
async function merchantsFor(
  adminPb: PocketBase,
  decisions: readonly Decision[],
): Promise<Map<string, MerchantResult>> {
  try {
    return await resolveMerchants(
      adminPb,
      decisions.map((d) => d.merchant),
    );
  } catch (err) {
    // A merchant link is cosmetic; categorization must not fail over it.
    console.error("[categorize] merchant resolution failed:", err);
    return new Map();
  }
}

/** Writes decisions for existing rows, links merchants, and logs them. */
async function apply(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  rows: readonly repo.CategorizationRow[],
  decisions: readonly Decision[],
): Promise<number> {
  const merchants = await merchantsFor(adminPb, decisions);
  const writes: repo.CategoryWrite[] = [];
  rows.forEach((row, i) => {
    const d = decisions[i]!;
    const merchantId = merchants.get(d.merchant.key)?.id;
    const changed =
      row.category !== d.category ||
      row.categorySource !== d.categorySource ||
      row.categoryStatus !== d.status ||
      (!row.merchantId && merchantId);
    if (!changed) return;
    writes.push({
      id: row.id,
      category: d.category,
      categorySource: d.categorySource,
      categoryStatus: d.status,
      ...(!row.merchantId && merchantId ? { merchantId } : {}),
    });
  });
  await repo.writeRows(pb, writes);
  await decisionLog.record(
    adminPb,
    trackerId,
    userId,
    rows.map((row, i) => {
      const d = decisions[i]!;
      return {
        transactionId: row.id,
        category: d.category,
        confidence: d.confidence,
        reason: d.reason,
        merchantName: d.merchant.key ? d.merchant.name : null,
        model: d.model ?? null,
        source: d.source,
        merchantKey: d.merchant.key,
      };
    }),
  );
  return writes.length;
}

const toPipelineRow = (r: repo.CategorizationRow): PipelineRow => ({
  ref: r.id,
  type: r.type,
  description: r.description,
  remittance: r.remittance,
  amount: r.amount,
  date: r.date,
  account: r.accountName,
});

/** Categorizes specific rows of the tracker. Confirmed rows are left out. */
export async function categorizeTransactions(
  pb: PocketBase,
  adminPb: PocketBase,
  userId: Id,
  trackerId: Id,
  ids: readonly Id[],
): Promise<{ rows: repo.CategorizationRow[]; decisions: Decision[]; aiStatus: AiStatus }> {
  const rows = (await repo.getRows(pb, trackerId, ids)).filter((r) => !repo.isConfirmed(r));
  if (!rows.length) return { rows, decisions: [], aiStatus: "skipped" };

  const [knowledge, ai] = await Promise.all([
    loadKnowledge(pb, trackerId),
    getTrackerAi(adminPb, trackerId),
  ]);
  const { decisions, aiStatus } = await decide(knowledge, rows.map(toPipelineRow), ai);
  await apply(pb, adminPb, trackerId, userId, rows, decisions);
  return { rows, decisions, aiStatus };
}

export interface CategorizeAllResult {
  processed: number;
  updated: number;
  skipped: number;
  needsReview: number;
  bySource: Record<DecisionSource, number>;
  aiStatus: AiStatus;
}

const PAGE_SIZE = 200;

/**
 * Re-categorizes every unconfirmed row of the tracker, a page at a time.
 * Transfer legs are always skipped. Confirmed rows are skipped too, unless
 * `fresh` is set: then every row is decided anew, ignoring learned rules and
 * earlier choices, which stay stored. Synchronous: a tracker with thousands of
 * rows and AI on takes a while.
 */
export async function categorizeAll(
  pb: PocketBase,
  adminPb: PocketBase,
  userId: Id,
  trackerId: Id,
  opts: { fresh?: boolean } = {},
): Promise<CategorizeAllResult> {
  const fresh = opts.fresh === true;
  const [knowledge, ai, links] = await Promise.all([
    fresh ? loadBlankKnowledge(pb, trackerId) : loadKnowledge(pb, trackerId),
    getTrackerAi(adminPb, trackerId),
    transferLinks.listForTracker(pb, trackerId),
  ]);
  // Without a model, a fresh run would only throw away the user's choices.
  if (fresh && !canAsk(ai)) {
    throw badRequest("Turn on AI categorization before re-categorizing everything");
  }
  const transferLegs = new Set(
    links.filter((l) => l.status === "active").flatMap((l) => [l.expenseId, l.incomeId]),
  );

  const result: CategorizeAllResult = {
    processed: 0,
    updated: 0,
    skipped: 0,
    needsReview: 0,
    bySource: { rule: 0, history: 0, ai: 0, brand: 0, keyword: 0, fallback: 0 },
    aiStatus: canAsk(ai) ? "skipped" : ai.status,
  };

  const allRows = (await repo.pageRows(pb, trackerId, 1, 1)).total;
  let unconfirmed = 0;
  for (let page = 1; ; page++) {
    const { rows, totalPages, total } = await repo.pageRows(pb, trackerId, page, PAGE_SIZE, {
      unconfirmedOnly: !fresh,
    });
    if (page === 1) unconfirmed = total;
    const targets = rows.filter((r) => !transferLegs.has(r.id));
    result.skipped += rows.length - targets.length;

    if (targets.length) {
      const { decisions, aiStatus } = await decide(knowledge, targets.map(toPipelineRow), ai);
      result.updated += await apply(pb, adminPb, trackerId, userId, targets, decisions);
      result.processed += targets.length;
      result.aiStatus = canAsk(ai) ? combineStatus(result.aiStatus, aiStatus) : ai.status;
      for (const d of decisions) {
        result.bySource[d.source]++;
        if (d.status === "review") result.needsReview++;
      }
    }
    if (page >= totalPages) break;
  }

  // Confirmed rows were never fetched; they count as skipped too.
  result.skipped += Math.max(0, allRows - unconfirmed);
  // Counts only, so the deploy logs show which provider ran without any booking text.
  // warn because the lint rule allows only warn and error on the server.
  console.warn(
    `[ai] categorize-all: provider=${ai.jev ? "jev" : ai.client ? "litellm" : "none"} fresh=${fresh} ` +
      `status=${result.aiStatus} processed=${result.processed} updated=${result.updated} ` +
      `ai=${result.bySource.ai} review=${result.needsReview}`,
  );
  return result;
}

/** A pick for a row about to be created (bank sync, MCP, statement import). */
export interface NewRowPick {
  category: string;
  categorySource: Decision["categorySource"];
  categoryStatus: Decision["status"];
  merchantId: Id | null;
  decision: Decision;
}

/** Categorizes rows that do not exist yet and resolves their merchants.
 *  Nothing is written but merchants. */
export async function categorizeNew(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: Id,
  rows: readonly PipelineRow[],
  opts: { linkMerchants?: boolean } = {},
): Promise<{ picks: NewRowPick[]; aiStatus: AiStatus }> {
  if (!rows.length) return { picks: [], aiStatus: "skipped" };
  const [knowledge, ai] = await Promise.all([
    loadKnowledge(pb, trackerId),
    getTrackerAi(adminPb, trackerId),
  ]);
  const { decisions, aiStatus } = await decide(knowledge, rows, ai);
  const merchants =
    opts.linkMerchants === false ? new Map() : await merchantsFor(adminPb, decisions);
  return {
    aiStatus,
    picks: decisions.map((d) => ({
      category: d.category,
      categorySource: d.categorySource,
      categoryStatus: d.status,
      merchantId: merchants.get(d.merchant.key)?.id ?? null,
      decision: d,
    })),
  };
}

/** Logs decisions made for rows created after categorizeNew. */
export async function logNewRows(
  adminPb: PocketBase,
  trackerId: Id,
  userId: Id,
  entries: ReadonlyArray<{ transactionId: Id; decision: Decision }>,
): Promise<void> {
  await decisionLog.record(
    adminPb,
    trackerId,
    userId,
    entries.map(({ transactionId, decision: d }) => ({
      transactionId,
      category: d.category,
      confidence: d.confidence,
      reason: d.reason,
      merchantName: d.merchant.key ? d.merchant.name : null,
      model: d.model ?? null,
      source: d.source,
      merchantKey: d.merchant.key,
    })),
  );
}
