import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getAIClient, getDefaultModel, isAIConfigured } from "./client";
import {
  CATEGORIZATION_SYSTEM_PROMPT,
  CATEGORIZATION_SYSTEM_PROMPT_COMPACT,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  buildUserPromptWithExamples,
  buildUserPromptWithPatterns,
} from "./prompts";
import { suggestCategory } from "@/lib/transaction-matcher";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";

export interface CategorizationInput {
  id: number;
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
  id: number;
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
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  transactionIds: number[],
  options: CategorizeOptions = {}
): Promise<CategorizationOutput[]> {
  console.log(`[categorize] categorizeTransactions called: ${transactionIds.length} ids, tracker=${trackerId}`);

  if (transactionIds.length === 0) {
    return [];
  }

  const clampedIds = transactionIds.slice(0, MAX_TRANSACTIONS);
  console.log(`[categorize] clamped to ${clampedIds.length} transactions (max ${MAX_TRANSACTIONS})`);

  const [expensesResult, incomesResult] = await Promise.all([
    fetchExpenses(supabase, userId, trackerId, clampedIds),
    fetchIncomes(supabase, userId, trackerId, clampedIds),
  ]);

  const expenseMap: CategorizationInput[] = (expensesResult ?? []).map((e) => ({
    id: e.id,
    transactionType: "expense" as const,
    description: e.description,
    amount: e.amount,
    date: e.expense_date,
    existingCategory: e.category || undefined,
    categorySource: e.category_source,
  }));

  const incomeMap: CategorizationInput[] = (incomesResult ?? []).map((i) => ({
    id: i.id,
    transactionType: "income" as const,
    description: i.description,
    amount: i.amount,
    date: i.income_date,
    existingCategory: i.category || undefined,
    categorySource: i.category_source,
  }));

  const allTransactions = [...expenseMap, ...incomeMap];

  if (allTransactions.length === 0) {
    return [];
  }

  const foundIds = new Set(allTransactions.map((t) => t.id));
  const missingIds = new Set(clampedIds.filter((id) => !foundIds.has(id)));

  const trackerSettings = await fetchTrackerSettings(supabase, trackerId);

  let aiResults: Map<number, CategorizationOutput> | null = null;

  const nonManualTransactions = allTransactions.filter(
    (tx) => tx.categorySource !== "manual"
  );

  if (nonManualTransactions.length > 0) {
    aiResults = await callAICategorization(supabase, userId, trackerId, nonManualTransactions, trackerSettings, options);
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

  const aiCount = results.filter((r) => r.source === "ai").length;
  const fallbackCount = results.filter((r) => r.source === "fallback").length;
  const manualCount = results.filter((r) => r.categorySource === "manual").length;
  console.log(`[categorize] results summary: ${aiCount} ai, ${fallbackCount} fallback, ${manualCount} manual, ${results.length} total`);

  const effectiveModel = trackerSettings?.ai_model || getDefaultModel();

  await storeCategorizationLogs(supabase, userId, trackerId, results, effectiveModel);

  return results;
}

export async function categorizeRawTransactions(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  transactions: { description: string; amount: number; date: string; type: "expense" | "income" }[],
  options: CategorizeOptions = {}
): Promise<{ index: number; category: string; confidence: number; reason: string; merchantSuggestion: string | null }[]> {
  if (transactions.length === 0) return [];

  const clamped = transactions.slice(0, MAX_TRANSACTIONS);

  const inputs: CategorizationInput[] = clamped.map((t, i) => ({
    id: -(i + 1),
    transactionType: t.type,
    description: t.description,
    amount: t.amount,
    date: t.date,
  }));

  const trackerSettings = await fetchTrackerSettings(supabase, trackerId);

  const aiResults = await callAICategorization(supabase, userId, trackerId, inputs, trackerSettings, options);

  const results: { index: number; category: string; confidence: number; reason: string; merchantSuggestion: string | null }[] = [];

  for (let i = 0; i < clamped.length; i++) {
    const tx = clamped[i];
    const aiResult = aiResults?.get(-(i + 1));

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
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  allTransactions: CategorizationInput[],
  trackerSettings: { ai_enabled: boolean; ai_model: string | null; ai_custom_prompt: string | null; ai_base_url: string | null; ai_api_key: string | null } | null,
  options: CategorizeOptions = {}
): Promise<Map<number, CategorizationOutput> | null> {
  const overrides = trackerSettings?.ai_base_url || trackerSettings?.ai_api_key
    ? {
        baseURL: trackerSettings.ai_base_url || undefined,
        apiKey: trackerSettings.ai_api_key || undefined,
      }
    : undefined;

  if (!isAIConfigured(overrides) || trackerSettings?.ai_enabled === false) {
    console.log("[categorize] AI not configured or disabled, skipping");
    return null;
  }

  try {
    const patternTransactions = await fetchPatternTransactions(supabase, userId, trackerId);
    console.log(`[categorize] patterns loaded: ${patternTransactions.length} patterns, ${allTransactions.length} transactions to categorize`);

    const effectiveSystemPrompt =
      options.systemPrompt ||
      trackerSettings?.ai_custom_prompt ||
      (options.mode === "compact"
        ? CATEGORIZATION_SYSTEM_PROMPT_COMPACT
        : CATEGORIZATION_SYSTEM_PROMPT);

    const aiClient = getAIClient(overrides ? { baseURL: overrides.baseURL, apiKey: overrides.apiKey } : undefined);
    const model = trackerSettings?.ai_model || getDefaultModel();
    const maxTokens = Math.min(16384, Math.max(4000, allTransactions.length * 200));

    console.log(`[categorize] calling AI: model=${model}, txCount=${allTransactions.length}, maxTokens=${maxTokens}, timeoutMs=${LITELLM_TIMEOUT_MS} (abort) + 5000 (race)`);

    const messages: ChatCompletionMessageParam[] = [
      { role: "system", content: effectiveSystemPrompt },
    ];

    const userPrompt = patternTransactions.length > 0
      ? buildUserPromptWithPatterns(allTransactions, patternTransactions)
      : buildUserPromptWithExamples(allTransactions);

    console.log(`[categorize] prompt size: system=${effectiveSystemPrompt.length} chars, user=${userPrompt.length} chars`);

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
    const aiStartTime = Date.now();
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
          { signal: controller.signal }
        ),
        racePromise,
      ]);

      const duration = Date.now() - aiStartTime;
      responseContent = response.choices[0]?.message?.content ?? null;
      const usage = response.usage;
      console.log(`[categorize] AI response received: duration=${duration}ms, content_length=${responseContent?.length ?? 0}, prompt_tokens=${usage?.prompt_tokens ?? '?'}, completion_tokens=${usage?.completion_tokens ?? '?'}, finish_reason=${response.choices[0]?.finish_reason ?? '?'}`);

      if (responseContent) {
        console.log(`[categorize] raw response (first 500 chars): ${responseContent.slice(0, 500)}`);
      } else {
        console.warn("[categorize] AI response had no content");
      }
    } finally {
      clearTimeout(abortTimeoutId);
      if (raceTimeoutId) clearTimeout(raceTimeoutId);
    }

    if (responseContent) {
      const parsed = parseCategorizationResponse(responseContent, allTransactions);
      console.log(`[categorize] parsed ${parsed.length}/${allTransactions.length} transactions from AI response`);
      if (parsed.length < allTransactions.length && parsed.length > 0) {
        console.warn(`[categorize] incomplete parse: ${parsed.length}/${allTransactions.length} — likely truncated or malformed JSON, response end: ${responseContent.slice(-200)}`);
      }
      if (parsed.length === 0) {
        console.error(`[categorize] zero entries parsed! Full response (${responseContent.length} chars): ${responseContent.slice(0, 1000)}`);
      }
      return new Map(parsed.map((r) => [r.id, r]));
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    console.warn("[categorize] AI categorization failed, falling back to keyword matching:", message);
    if (stack) console.warn(`[categorize] error stack: ${stack}`);
  }

  return null;
}

function isValidCategory(category: string, type: "expense" | "income"): boolean {
  const set = type === "expense" ? VALID_EXPENSE_CATEGORIES : VALID_INCOME_CATEGORIES;
  return set.has(category.toLowerCase());
}

async function fetchExpenses(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  ids: number[]
) {
  const { data, error } = await supabase
    .from("expenses")
    .select("id, description, amount, expense_date, category, category_source")
    .eq("user_id", userId)
    .eq("tracker_id", trackerId)
    .in("id", ids);

  if (error) {
    console.error("Error fetching expenses for categorization:", error);
    return null;
  }

  return data;
}

async function fetchIncomes(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  ids: number[]
) {
  const { data, error } = await supabase
    .from("incomes")
    .select("id, description, amount, income_date, category, category_source")
    .eq("user_id", userId)
    .eq("tracker_id", trackerId)
    .in("id", ids);

  if (error) {
    console.error("Error fetching incomes for categorization:", error);
    return null;
  }

  return data;
}

async function fetchPatternTransactions(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number
): Promise<{ description: string; category: string; transactionType: "expense" | "income" }[]> {
  const [expensesResult, incomesResult, correctionsResult] = await Promise.all([
    supabase
      .from("expenses")
      .select("id, description, category")
      .eq("user_id", userId)
      .eq("tracker_id", trackerId)
      .not("category", "is", null)
      .neq("category", "other")
      .order("expense_date", { ascending: false })
      .limit(PATTERN_HISTORY_LIMIT),
    supabase
      .from("incomes")
      .select("id, description, category")
      .eq("user_id", userId)
      .eq("tracker_id", trackerId)
      .not("category", "is", null)
      .neq("category", "other")
      .order("income_date", { ascending: false })
      .limit(PATTERN_HISTORY_LIMIT),
    supabase
      .from("categorization_log")
      .select("transaction_type, transaction_id, user_corrected_category")
      .eq("user_id", userId)
      .eq("tracker_id", trackerId)
      .not("user_corrected_category", "is", null),
  ]);

  const correctionsByKey = new Map<string, string>();
  for (const c of (correctionsResult.data ?? [])) {
    if (c.user_corrected_category) {
      correctionsByKey.set(`${c.transaction_type}:${c.transaction_id}`, c.user_corrected_category);
    }
  }

  const patterns: { description: string; category: string; transactionType: "expense" | "income" }[] = [];

  for (const e of (expensesResult.data ?? [])) {
    if (e.description && e.category) {
      const corrected = correctionsByKey.get(`expense:${e.id}`);
      patterns.push({
        description: e.description,
        category: corrected ?? e.category,
        transactionType: "expense",
      });
    }
  }

  for (const i of (incomesResult.data ?? [])) {
    if (i.description && i.category) {
      const corrected = correctionsByKey.get(`income:${i.id}`);
      patterns.push({
        description: i.description,
        category: corrected ?? i.category,
        transactionType: "income",
      });
    }
  }

  return patterns.slice(0, PATTERN_HISTORY_LIMIT);
}

export async function recordUserCorrection(
  supabase: SupabaseClient<Database>,
  trackerId: number,
  transactionType: "expense" | "income",
  transactionId: number,
  correctedCategory: string
): Promise<{ recorded: boolean }> {
  // NOTE: select-then-update is not atomic here, but concurrent writes to the same
  // transaction produce the same value (idempotent). Two simultaneous corrections for
  // the same transaction both set user_corrected_category to the user's chosen category.
  // This is a known non-issue — no data corruption possible.
  const { data: existing } = await supabase
    .from("categorization_log")
    .select("id")
    .eq("tracker_id", trackerId)
    .eq("transaction_type", transactionType)
    .eq("transaction_id", transactionId)
    .maybeSingle();

  if (!existing) return { recorded: false };

  await supabase
    .from("categorization_log")
    .update({
      user_corrected_category: correctedCategory,
    })
    .eq("id", existing.id);

  return { recorded: true };
}

async function fetchTrackerSettings(
  supabase: SupabaseClient<Database>,
  trackerId: number
): Promise<{ ai_enabled: boolean; ai_model: string | null; ai_custom_prompt: string | null; ai_base_url: string | null; ai_api_key: string | null } | null> {
  const { data, error } = await supabase
    .from("tracker_settings")
    .select("ai_enabled, ai_model, ai_custom_prompt, ai_base_url, ai_api_key")
    .eq("tracker_id", trackerId)
    .maybeSingle();

  if (error) {
    console.error("Error fetching tracker settings:", error);
    return null;
  }

  return data;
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
  if (obj.confidence !== undefined && (typeof obj.confidence !== "number" || !isFinite(obj.confidence))) return null;
  if (obj.reason !== undefined && typeof obj.reason !== "string") return null;
  if (obj.merchantSuggestion !== undefined && typeof obj.merchantSuggestion !== "string") return null;

  return {
    id: obj.id,
    category: obj.category.toLowerCase(),
    confidence: typeof obj.confidence === "number" ? obj.confidence : 0,
    reason: typeof obj.reason === "string" ? obj.reason : "",
    merchantSuggestion: typeof obj.merchantSuggestion === "string" ? obj.merchantSuggestion : null,
  };
}

function parseCategorizationResponse(
  content: string,
  transactions: CategorizationInput[]
): CategorizationOutput[] {
  const results: CategorizationOutput[] = [];
  const validIds = new Set(transactions.map((t) => t.id));
  const txMap = new Map(transactions.map((t) => [t.id, t]));

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (parseErr) {
    console.error(
      `[categorize] JSON parse failed: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}. Content length: ${content.length}, first 200: "${content.slice(0, 200)}", last 200: "${content.slice(-200)}"`
    );
    return results;
  }

  const entries: unknown[] =
    typeof parsed === "object" && parsed !== null && Array.isArray((parsed as Record<string, unknown>).results)
      ? (parsed as Record<string, unknown>).results as unknown[]
      : Array.isArray(parsed)
        ? parsed
        : [];

  for (const raw of entries) {
    const entry = parseCategorizationEntry(raw);
    if (!entry || !validIds.has(entry.id)) continue;

    const tx = txMap.get(entry.id);
    results.push({
      id: entry.id,
      transactionType: tx?.transactionType || "expense",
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

async function storeCategorizationLogs(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  results: CategorizationOutput[],
  model: string
): Promise<void> {
  const validResults = results.filter((r) => !r.error);
  console.log(`[categorize] storeCategorizationLogs: ${validResults.length} valid results, ${results.length - validResults.length} with errors`);

  const rows = validResults.map((r) => ({
    tracker_id: trackerId,
    transaction_type: r.transactionType,
    transaction_id: r.id,
    ai_category: r.category,
    ai_confidence: r.confidence,
    ai_reason: r.reason || null,
    ai_merchant_suggestion: r.merchantSuggestion,
    ai_model: model,
    user_id: userId,
  }));

  if (rows.length === 0) return;

  const { error } = await supabase.from("categorization_log").upsert(rows, {
    onConflict: "tracker_id, transaction_type, transaction_id",
    ignoreDuplicates: true,
  } as never);

  if (error) {
    console.error(`[categorize] upsert failed: ${error.message}`, error);
    throw new Error(`Failed to store categorization logs: ${error.message}`);
  }

  console.log(`[categorize] stored ${rows.length} categorization logs`);
}
