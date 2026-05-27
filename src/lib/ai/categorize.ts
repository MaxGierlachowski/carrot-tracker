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
  error?: string;
}

interface CategorizeOptions {
  systemPrompt?: string;
  mode?: "full" | "compact";
  maxTransactions?: number;
}

const MAX_TRANSACTIONS = 100;
const PATTERN_HISTORY_LIMIT = 50;
const LITELLM_TIMEOUT_MS = 25000;
const VALID_EXPENSE_CATEGORIES = new Set<string>(EXPENSE_CATEGORIES);
const VALID_INCOME_CATEGORIES = new Set<string>(INCOME_CATEGORIES);

export async function categorizeTransactions(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  transactionIds: number[],
  options: CategorizeOptions = {}
): Promise<CategorizationOutput[]> {
  if (transactionIds.length === 0) {
    return [];
  }

  const clampedIds = transactionIds.slice(0, MAX_TRANSACTIONS);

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
  }));

  const incomeMap: CategorizationInput[] = (incomesResult ?? []).map((i) => ({
    id: i.id,
    transactionType: "income" as const,
    description: i.description,
    amount: i.amount,
    date: i.income_date,
    existingCategory: i.category || undefined,
  }));

  const allTransactions = [...expenseMap, ...incomeMap];

  if (allTransactions.length === 0) {
    return [];
  }

  const requestedIds = new Set(clampedIds);
  const foundIds = new Set(allTransactions.map((t) => t.id));
  const missingIds = new Set([...requestedIds].filter((id) => !foundIds.has(id)));

  for (const missingId of missingIds) {
    allTransactions.push({
      id: missingId,
      transactionType: "expense",
      description: "",
      amount: 0,
      date: "",
    });
  }

  let aiResults: Map<number, CategorizationOutput> | null = null;

  if (isAIConfigured()) {
    try {
      const patternTransactions = await fetchPatternTransactions(
        supabase,
        userId,
        trackerId
      );

      const trackerSettings = await fetchTrackerSettings(supabase, trackerId);

      if (trackerSettings?.ai_enabled === false) {
        throw new Error("AI disabled for this tracker");
      }

      const effectiveSystemPrompt =
        options.systemPrompt ||
        trackerSettings?.ai_custom_prompt ||
        (options.mode === "compact"
          ? CATEGORIZATION_SYSTEM_PROMPT_COMPACT
          : CATEGORIZATION_SYSTEM_PROMPT);

      const aiClient = getAIClient();
      const model = trackerSettings?.ai_model || getDefaultModel();

      const messages: ChatCompletionMessageParam[] = [
        { role: "system", content: effectiveSystemPrompt },
      ];

      const userPrompt = patternTransactions.length > 0
        ? buildUserPromptWithPatterns(allTransactions, patternTransactions)
        : buildUserPromptWithExamples(allTransactions);

      messages.push({ role: "user", content: userPrompt });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), LITELLM_TIMEOUT_MS);

      let responseContent: string | null = null;
      try {
        const response = await aiClient.chat.completions.create(
          {
            model,
            messages,
            response_format: { type: "text" },
            temperature: 0.1,
            max_tokens: 4000,
          },
          { signal: controller.signal }
        );

        responseContent = response.choices[0]?.message?.content ?? null;
      } finally {
        clearTimeout(timeoutId);
      }

      if (responseContent) {
        aiResults = new Map(
          parseCategorizationResponse(
            responseContent,
            allTransactions
          ).map((r) => [r.id, r])
        );
      }
    } catch (err) {
      console.warn(
        "AI categorization failed, falling back to keyword matching:",
        err instanceof Error ? err.message : String(err)
      );
    }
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
        error: "Transaction not found",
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
      });
    }
  }

  const effectiveModel =
    (await fetchTrackerSettings(supabase, trackerId))?.ai_model || getDefaultModel();

  await storeCategorizationLogs(supabase, userId, trackerId, results, effectiveModel);

  return results;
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
    .select("id, description, amount, expense_date, category")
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
    .select("id, description, amount, income_date, category")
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
  const [expensesResult, incomesResult] = await Promise.all([
    supabase
      .from("expenses")
      .select("description, category")
      .eq("user_id", userId)
      .eq("tracker_id", trackerId)
      .not("category", "is", null)
      .neq("category", "other")
      .order("expense_date", { ascending: false })
      .limit(PATTERN_HISTORY_LIMIT),
    supabase
      .from("incomes")
      .select("description, category")
      .eq("user_id", userId)
      .eq("tracker_id", trackerId)
      .not("category", "is", null)
      .neq("category", "other")
      .order("income_date", { ascending: false })
      .limit(PATTERN_HISTORY_LIMIT),
  ]);

  const patterns: { description: string; category: string; transactionType: "expense" | "income" }[] = [];

  for (const e of (expensesResult.data ?? [])) {
    if (e.description && e.category) {
      patterns.push({
        description: e.description,
        category: e.category,
        transactionType: "expense",
      });
    }
  }

  for (const i of (incomesResult.data ?? [])) {
    if (i.description && i.category) {
      patterns.push({
        description: i.description,
        category: i.category,
        transactionType: "income",
      });
    }
  }

  return patterns.slice(0, PATTERN_HISTORY_LIMIT);
}

async function fetchTrackerSettings(
  supabase: SupabaseClient<Database>,
  trackerId: number
): Promise<{ ai_enabled: boolean; ai_model: string | null; ai_custom_prompt: string | null } | null> {
  const { data, error } = await supabase
    .from("tracker_settings")
    .select("ai_enabled, ai_model, ai_custom_prompt")
    .eq("tracker_id", trackerId)
    .maybeSingle();

  if (error) {
    console.error("Error fetching tracker settings:", error);
    return null;
  }

  return data;
}

function parseCategorizationResponse(
  content: string,
  transactions: CategorizationInput[]
): CategorizationOutput[] {
  const results: CategorizationOutput[] = [];
  const validIds = new Set(transactions.map((t) => t.id));

  const lines = content
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  for (const line of lines) {
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(line);
    } catch {
      const match = line.match(
        /\{.*"id"\s*:\s*(\d+).*"category"\s*:\s*"([^"]+)".*"confidence"\s*:\s*([0-9.]+)/
      );
      if (match) {
        const id = Number(match[1]);
        if (!validIds.has(id)) continue;
        const reasonMatch = line.match(/"reason"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        const merchantMatch = line.match(/"merchantSuggestion"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        const confidence = validateConfidence(Number(match[3]));

        results.push({
          id,
          transactionType: transactions.find((t) => t.id === id)?.transactionType || "expense",
          category: match[2].toLowerCase(),
          confidence,
          reason: reasonMatch?.[1] || "",
          merchantSuggestion: merchantMatch?.[1] || null,
          source: "ai",
        });
      }
      continue;
    }

    if (
      parsed &&
      typeof parsed.id === "number" &&
      validIds.has(parsed.id) &&
      typeof parsed.category === "string"
    ) {
      const tx = transactions.find((t) => t.id === parsed!.id);
      results.push({
        id: parsed.id as number,
        transactionType: tx?.transactionType || "expense",
        category: String(parsed.category).toLowerCase(),
        confidence: validateConfidence(Number(parsed.confidence)),
        reason: typeof parsed.reason === "string" ? parsed.reason : "",
        merchantSuggestion:
          typeof parsed.merchantSuggestion === "string" ? parsed.merchantSuggestion : null,
        source: "ai",
      });
    }
  }

  if (results.length === 0 && lines.length > 0) {
    try {
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (
            typeof entry.id === "number" &&
            validIds.has(entry.id) &&
            typeof entry.category === "string"
          ) {
            const tx = transactions.find((t) => t.id === entry.id);
            results.push({
              id: entry.id as number,
              transactionType: tx?.transactionType || "expense",
              category: String(entry.category).toLowerCase(),
              confidence: validateConfidence(Number(entry.confidence) || 0),
              reason: typeof entry.reason === "string" ? entry.reason : "",
              merchantSuggestion:
                typeof entry.merchantSuggestion === "string" ? entry.merchantSuggestion : null,
              source: "ai",
            });
          }
        }
      }
    } catch {
      // not JSONL or JSON array — no results
    }
  }

  return results;
}

function validateConfidence(raw: unknown): number {
  if (typeof raw !== "number" || !isFinite(raw)) {
    console.warn(`Invalid confidence value received from AI: ${String(raw)}, defaulting to 0.5`);
    return 0.5;
  }
  return Math.min(1, Math.max(0, raw));
}

async function storeCategorizationLogs(
  supabase: SupabaseClient<Database>,
  userId: string,
  trackerId: number,
  results: CategorizationOutput[],
  model: string
): Promise<void> {
  const rows = results.map((r) => ({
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
    onConflict: "transaction_type, transaction_id",
    ignoreDuplicates: false,
  } as never);

  if (error) {
    console.error("Error storing categorization logs:", error);
  }
}
