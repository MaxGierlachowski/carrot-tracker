import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type PocketBase from "pocketbase";

import {
  buildUserPromptWithExamples,
  buildUserPromptWithPatterns,
  CATEGORIZATION_SYSTEM_PROMPT,
  CATEGORIZATION_SYSTEM_PROMPT_COMPACT,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
} from "@/lib/ai/prompts";
import { suggestCategory } from "@/lib/matching-score";

import { categorizationLog, trackerSettings as settingsRepo } from "../../repositories/misc";
import * as transactionsRepo from "../../repositories/transactions";
import { getAIClient, getDefaultModel, isAIConfigured } from "./client";

export interface CategorizationInput {
  id: string;
  transactionType: "expense" | "income";
  description: string;
  amount: number;
  date: string;
  existingCategory?: string;
  categorySource?: string;
}

export interface CategorizationResult {
  category: string;
  confidence: number;
  reason: string;
  merchantSuggestion: string | null;
}

export interface CategorizationOutput {
  id: string;
  transactionType: "expense" | "income";
  category: string;
  confidence: number;
  reason: string;
  merchantSuggestion: string | null;
  source: "ai" | "fallback";
  categorySource: "ai" | "keyword" | "manual" | "merchant";
  error?: string;
}

interface CategorizeOptions {
  systemPrompt?: string;
  mode?: "full" | "compact";
}

const MAX_TRANSACTIONS = 100;
const PATTERN_HISTORY_LIMIT = 50;
const LITELLM_TIMEOUT_MS = 180000;
const VALID_EXPENSE_CATEGORIES = new Set<string>(EXPENSE_CATEGORIES);
const VALID_INCOME_CATEGORIES = new Set<string>(INCOME_CATEGORIES);

export async function categorizeTransactions(
  pb: PocketBase,
  adminPb: PocketBase,
  userId: string,
  trackerId: string,
  transactionIds: string[],
  options: CategorizeOptions = {},
): Promise<CategorizationOutput[]> {
  if (transactionIds.length === 0) {
    return [];
  }

  const clampedIds = transactionIds.slice(0, MAX_TRANSACTIONS);

  const allTransactions = await fetchTransactions(pb, trackerId, clampedIds);

  if (allTransactions.length === 0) {
    return [];
  }

  const foundIds = new Set(allTransactions.map((t) => t.id));
  const missingIds = new Set(clampedIds.filter((id) => !foundIds.has(id)));

  const trackerSettings = await fetchTrackerSettings(adminPb, trackerId);

  let aiResults: Map<string, CategorizationOutput> | null = null;

  const nonManualTransactions = allTransactions.filter((tx) => tx.categorySource !== "manual");

  if (nonManualTransactions.length > 0) {
    aiResults = await callAICategorization(
      pb,
      adminPb,
      trackerId,
      nonManualTransactions,
      trackerSettings,
      options,
    );
  }

  const results: CategorizationOutput[] = [];

  for (const tx of allTransactions) {
    if (missingIds.has(tx.id)) {
      results.push({
        id: tx.id,
        transactionType: tx.transactionType,
        category: "other",
        confidence: 0,
        reason: "Transaction not found",
        merchantSuggestion: null,
        source: "fallback",
        categorySource: "keyword",
        error: "Transaction not found",
      });
      continue;
    }

    if (tx.categorySource === "manual") {
      results.push({
        id: tx.id,
        transactionType: tx.transactionType,
        category: tx.existingCategory || "other",
        confidence: 1.0,
        reason: "User-set category — preserved by CEO rule",
        merchantSuggestion: null,
        source: "fallback",
        categorySource: "manual",
      });
      continue;
    }

    const aiResult = aiResults?.get(tx.id);

    if (aiResult && isValidCategory(aiResult.category, tx.transactionType)) {
      results.push(aiResult);
    } else if (aiResult) {
      const fallbackCategory =
        suggestCategory(tx.description, tx.transactionType === "income") || "other";

      results.push({
        id: tx.id,
        transactionType: tx.transactionType,
        category: fallbackCategory,
        confidence: 0.3,
        reason: "AI returned invalid category, fallback used",
        merchantSuggestion: aiResult.merchantSuggestion,
        source: "ai",
        categorySource: "keyword",
        error: `AI category "${aiResult.category}" is not a valid ${tx.transactionType} category`,
      });
    } else {
      const fallbackCategory =
        suggestCategory(tx.description, tx.transactionType === "income") || "other";
      const keywordConfidence = fallbackCategory === "other" ? 0.2 : 0.5;

      results.push({
        id: tx.id,
        transactionType: tx.transactionType,
        category: fallbackCategory,
        confidence: keywordConfidence,
        reason: "AI unavailable, keyword-based fallback",
        merchantSuggestion: null,
        source: "fallback",
        categorySource: "keyword",
      });
    }
  }

  const effectiveModel = trackerSettings?.ai_model || getDefaultModel();

  await storeCategorizationLogs(adminPb, userId, trackerId, results, effectiveModel);

  return results;
}

export async function categorizeRawTransactions(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: string,
  transactions: { description: string; amount: number; date: string; type: "expense" | "income" }[],
  options: CategorizeOptions = {},
): Promise<
  {
    index: number;
    category: string;
    confidence: number;
    reason: string;
    merchantSuggestion: string | null;
  }[]
> {
  if (transactions.length === 0) return [];

  const clamped = transactions.slice(0, MAX_TRANSACTIONS);

  // These rows do not exist yet (statement preview), so they get placeholder
  // ids that the caller maps back to positions in the uploaded file.
  const inputs: CategorizationInput[] = clamped.map((t, i) => ({
    id: `preview-${i}`,
    transactionType: t.type,
    description: t.description,
    amount: t.amount,
    date: t.date,
  }));

  const trackerSettings = await fetchTrackerSettings(adminPb, trackerId);

  const aiResults = await callAICategorization(
    pb,
    adminPb,
    trackerId,
    inputs,
    trackerSettings,
    options,
  );

  const results: {
    index: number;
    category: string;
    confidence: number;
    reason: string;
    merchantSuggestion: string | null;
  }[] = [];

  for (let i = 0; i < clamped.length; i++) {
    const tx = clamped[i];
    const aiResult = aiResults?.get(`preview-${i}`);

    if (aiResult && isValidCategory(aiResult.category, tx.type)) {
      results.push({
        index: i,
        category: aiResult.category,
        confidence: aiResult.confidence,
        reason: aiResult.reason,
        merchantSuggestion: aiResult.merchantSuggestion,
      });
    } else if (aiResult) {
      const fallback = suggestCategory(tx.description, tx.type === "income") || "other";
      results.push({
        index: i,
        category: fallback,
        confidence: 0.3,
        reason: "AI returned invalid category, fallback used",
        merchantSuggestion: aiResult.merchantSuggestion,
      });
    } else {
      const fallback = suggestCategory(tx.description, tx.type === "income") || "other";
      results.push({
        index: i,
        category: fallback,
        confidence: fallback === "other" ? 0.2 : 0.5,
        reason: "AI unavailable, keyword-based fallback",
        merchantSuggestion: null,
      });
    }
  }

  return results;
}

async function callAICategorization(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: string,
  allTransactions: CategorizationInput[],
  trackerSettings: {
    ai_enabled: boolean;
    ai_model: string | null;
    ai_custom_prompt: string | null;
    ai_base_url: string | null;
    ai_api_key: string | null;
  } | null,
  options: CategorizeOptions = {},
): Promise<Map<string, CategorizationOutput> | null> {
  const overrides =
    trackerSettings?.ai_base_url || trackerSettings?.ai_api_key
      ? {
          baseURL: trackerSettings.ai_base_url || undefined,
          apiKey: trackerSettings.ai_api_key || undefined,
        }
      : undefined;

  if (!isAIConfigured(overrides) || trackerSettings?.ai_enabled === false) {
    return null;
  }

  try {
    const patternTransactions = await fetchPatternTransactions(pb, adminPb, trackerId);

    const effectiveSystemPrompt =
      options.systemPrompt ||
      trackerSettings?.ai_custom_prompt ||
      (options.mode === "compact"
        ? CATEGORIZATION_SYSTEM_PROMPT_COMPACT
        : CATEGORIZATION_SYSTEM_PROMPT);

    const aiClient = getAIClient(
      overrides ? { baseURL: overrides.baseURL, apiKey: overrides.apiKey } : undefined,
    );
    const model = trackerSettings?.ai_model || getDefaultModel();
    const maxTokens = Math.min(16384, Math.max(4000, allTransactions.length * 200));

    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: effectiveSystemPrompt },
    ];

    const userPrompt =
      patternTransactions.length > 0
        ? buildUserPromptWithPatterns(allTransactions, patternTransactions)
        : buildUserPromptWithExamples(allTransactions);

    messages.push({ role: "user", content: userPrompt });

    const controller = new AbortController();
    const abortTimeoutId = setTimeout(() => {
      console.warn(`[categorize] AbortController fired at ${LITELLM_TIMEOUT_MS}ms`);
      controller.abort();
    }, LITELLM_TIMEOUT_MS);

    let raceTimeoutId: ReturnType<typeof setTimeout> | undefined;
    const racePromise = new Promise<never>((_, reject) => {
      raceTimeoutId = setTimeout(() => {
        console.warn(`[categorize] Promise.race timeout fired at ${LITELLM_TIMEOUT_MS + 5000}ms`);
        reject(new Error("AI categorization timed out"));
      }, LITELLM_TIMEOUT_MS + 5000);
    });

    let responseContent: string | null = null;
    try {
      const response = await Promise.race([
        aiClient.chat.completions.create(
          {
            model,
            messages,
            response_format: { type: "json_object" },
            temperature: 0.1,
            max_tokens: maxTokens,
          },
          { signal: controller.signal },
        ),
        racePromise,
      ]);

      responseContent = response.choices[0]?.message?.content ?? null;

      if (!responseContent) {
        console.warn("[categorize] AI response had no content");
      }
    } finally {
      clearTimeout(abortTimeoutId);
      if (raceTimeoutId) clearTimeout(raceTimeoutId);
    }

    if (responseContent) {
      const parsed = parseCategorizationResponse(responseContent, allTransactions);
      if (parsed.length < allTransactions.length && parsed.length > 0) {
        console.warn(
          `[categorize] incomplete parse: ${parsed.length}/${allTransactions.length} — likely truncated or malformed JSON, response end: ${responseContent.slice(-200)}`,
        );
      }
      if (parsed.length === 0) {
        console.error(
          `[categorize] zero entries parsed! Full response (${responseContent.length} chars): ${responseContent.slice(0, 1000)}`,
        );
      }
      return new Map(parsed.map((r) => [r.id, r]));
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.warn(
      "[categorize] AI categorization failed, falling back to keyword matching:",
      message,
    );
    if (stack) console.warn(`[categorize] error stack: ${stack}`);
  }

  return null;
}

function isValidCategory(category: string, type: "expense" | "income"): boolean {
  const set = type === "expense" ? VALID_EXPENSE_CATEGORIES : VALID_INCOME_CATEGORIES;
  return set.has(category.toLowerCase());
}

/** Loads the rows to categorize. One collection now, so one query. */
async function fetchTransactions(
  pb: PocketBase,
  trackerId: string,
  ids: string[],
): Promise<CategorizationInput[]> {
  const rows = await transactionsRepo.getManyByIds(pb, ids);
  return rows
    .filter((t) => t.id)
    .map((t) => ({
      id: t.id,
      transactionType: t.type,
      description: t.description,
      amount: t.amount,
      date: t.date,
      existingCategory: t.category || undefined,
      categorySource: t.categorySource,
    }));
}

/**
 * Recent categorized transactions, used as few-shot examples so the model
 * follows the habits of this tracker. A category the user corrected by hand
 * outranks whatever the row currently says.
 */
async function fetchPatternTransactions(
  pb: PocketBase,
  adminPb: PocketBase,
  trackerId: string,
): Promise<{ description: string; category: string; transactionType: "expense" | "income" }[]> {
  const recent = await transactionsRepo.list(
    pb,
    { trackerId },
    { perPage: PATTERN_HISTORY_LIMIT, expand: false },
  );
  const usable = recent.items.filter((t) => t.category && t.category !== "other");
  if (!usable.length) return [];

  const corrections = await categorizationLog.listForTransactions(
    adminPb,
    usable.map((t) => t.id),
  );

  return usable.slice(0, PATTERN_HISTORY_LIMIT).map((t) => ({
    description: t.description,
    category: corrections.get(t.id)?.userCorrectedCategory ?? t.category,
    transactionType: t.type,
  }));
}

export async function recordUserCorrection(
  adminPb: PocketBase,
  transactionId: string,
  correctedCategory: string,
): Promise<{ recorded: boolean }> {
  const existing = await categorizationLog.findByTransaction(adminPb, transactionId);
  if (!existing) return { recorded: false };
  await categorizationLog.recordCorrection(adminPb, transactionId, correctedCategory);
  return { recorded: true };
}

/** Per-tracker AI configuration, including the key. Superuser-only. */
async function fetchTrackerSettings(
  adminPb: PocketBase,
  trackerId: string,
): Promise<{
  ai_enabled: boolean;
  ai_model: string | null;
  ai_custom_prompt: string | null;
  ai_base_url: string | null;
  ai_api_key: string | null;
} | null> {
  const record = await settingsRepo.raw(adminPb, trackerId);
  if (!record) return null;
  return {
    ai_enabled: Boolean(record.ai_enabled),
    ai_model: record.ai_model || null,
    ai_custom_prompt: record.ai_custom_prompt || null,
    ai_base_url: record.ai_base_url || null,
    ai_api_key: record.ai_api_key || null,
  };
}

interface ParsedCategorizationEntry {
  id: number;
  category: string;
  confidence: number;
  reason: string;
  merchantSuggestion: string | null;
}

function parseCategorizationEntry(raw: unknown): ParsedCategorizationEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "number" || obj.id < 1) return null;
  if (typeof obj.category !== "string" || obj.category.length === 0) return null;
  if (
    obj.confidence !== undefined &&
    (typeof obj.confidence !== "number" || !isFinite(obj.confidence))
  )
    return null;
  if (obj.reason !== undefined && typeof obj.reason !== "string") return null;
  if (obj.merchantSuggestion !== undefined && typeof obj.merchantSuggestion !== "string")
    return null;

  return {
    id: obj.id,
    category: obj.category.toLowerCase(),
    confidence: typeof obj.confidence === "number" ? obj.confidence : 0,
    reason: typeof obj.reason === "string" ? obj.reason : "",
    merchantSuggestion: typeof obj.merchantSuggestion === "string" ? obj.merchantSuggestion : null,
  };
}

/**
 * Maps the model's reply back onto the transactions it was asked about.
 *
 * The prompt numbers the rows 1..n and the model echoes that number, so a
 * response is matched by position rather than by record id.
 */
function parseCategorizationResponse(
  content: string,
  transactions: CategorizationInput[],
): CategorizationOutput[] {
  const results: CategorizationOutput[] = [];
  const byPosition = new Map(transactions.map((t, i) => [i + 1, t]));

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (parseErr) {
    console.error(
      `[categorize] JSON parse failed: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}. Content length: ${content.length}, first 200: "${content.slice(0, 200)}", last 200: "${content.slice(-200)}"`,
    );
    return results;
  }

  const entries: unknown[] =
    typeof parsed === "object" &&
    parsed !== null &&
    Array.isArray((parsed as Record<string, unknown>).results)
      ? ((parsed as Record<string, unknown>).results as unknown[])
      : Array.isArray(parsed)
        ? parsed
        : [];

  for (const raw of entries) {
    const entry = parseCategorizationEntry(raw);
    if (!entry) continue;
    const tx = byPosition.get(entry.id);
    if (!tx) continue;

    results.push({
      id: tx.id,
      transactionType: tx.transactionType,
      category: entry.category,
      confidence: validateConfidence(entry.confidence),
      reason: entry.reason,
      merchantSuggestion: entry.merchantSuggestion,
      source: "ai",
      categorySource: "ai",
    });
  }

  return results;
}

function validateConfidence(raw: unknown): number {
  const n = typeof raw === "number" && isFinite(raw) ? raw : 0;
  return Math.min(1, Math.max(0, n));
}

/**
 * Records what the AI predicted, for the accuracy dashboard.
 *
 * First write wins: an existing entry keeps the original prediction, so
 * re-running categorization cannot rewrite history and inflate accuracy.
 */
async function storeCategorizationLogs(
  adminPb: PocketBase,
  userId: string,
  trackerId: string,
  results: CategorizationOutput[],
  model: string,
): Promise<void> {
  for (const r of results) {
    if (r.error) continue;
    await categorizationLog.record(adminPb, trackerId, userId, {
      transactionId: r.id,
      aiCategory: r.category,
      aiConfidence: r.confidence,
      aiReason: r.reason || null,
      aiMerchantSuggestion: r.merchantSuggestion,
      aiModel: model,
      userCorrectedCategory: null,
    });
  }
}
