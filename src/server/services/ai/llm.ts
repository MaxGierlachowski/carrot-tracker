/**
 * The AI layer: sends rows to the model in batches and turns its answers into
 * decisions. No environment access, so the offline evaluation can call it with
 * a client of its own.
 *
 * Strict JSON first (`json_schema` with the category names as an enum); a
 * server that rejects that gets `json_object` from then on. Answers are
 * validated either way. Transaction text is never logged.
 */
import type OpenAI from "openai";

import {
  buildMerchantPrompt,
  buildSystemPrompt,
  buildUserPrompt,
  MERCHANT_SYSTEM_PROMPT,
  parseAnswer,
  parseMerchantAnswer,
  type PromptRow,
  responseSchema,
} from "@/lib/ai/prompts";

import {
  type CategoryIndex,
  type Decision,
  decision,
  type ExamplePicker,
  type PreparedRow,
} from "./decide";

export interface ModelConfig {
  client: OpenAI;
  model: string;
  customInstructions?: string | null;
}

export const AI_BATCH_SIZE = 40;
const CONCURRENCY = 3;

/** Models (by name) whose server refused `json_schema`. */
const jsonObjectOnly = new Set<string>();

function isSchemaRejection(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : "";
  return status === 400 && /response_format|json_schema|schema/i.test(message);
}

async function complete(
  config: ModelConfig,
  system: string,
  user: string,
  schema: ReturnType<typeof responseSchema> | null,
  maxTokens: number,
): Promise<string | null> {
  const useSchema = schema !== null && !jsonObjectOnly.has(config.model);
  try {
    const res = await config.client.chat.completions.create({
      model: config.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: useSchema
        ? { type: "json_schema", json_schema: schema }
        : { type: "json_object" },
      temperature: 0,
      max_tokens: maxTokens,
    });
    return res.choices[0]?.message?.content ?? null;
  } catch (err) {
    if (useSchema && isSchemaRejection(err)) {
      jsonObjectOnly.add(config.model);
      return complete(config, system, user, null, maxTokens);
    }
    throw err;
  }
}

/** Runs `fn` over `items` with at most `limit` in flight. */
export async function pool<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return out;
}

export interface AiOutcome {
  /** Decisions for the rows the model answered validly, by ref. */
  decisions: Map<string, Decision>;
  /** Rows sent but left without a valid answer. */
  unanswered: number;
  /** Batches that failed outright (network, timeout, garbage). */
  failedBatches: number;
  batches: number;
}

/**
 * Asks the model about `rows`. Never throws: a failed batch leaves its rows
 * unanswered and is counted, so the caller can fall back and report it.
 */
export async function askModel(
  config: ModelConfig,
  rows: readonly PreparedRow[],
  categories: CategoryIndex,
  examples: ExamplePicker,
): Promise<AiOutcome> {
  const outcome: AiOutcome = { decisions: new Map(), unanswered: 0, failedBatches: 0, batches: 0 };
  if (!rows.length) return outcome;

  const system = buildSystemPrompt(categories.categories, config.customInstructions);
  const schema = responseSchema(
    categories.categories.map((c) => c.name.toLowerCase()).concat("other"),
  );

  const batches: PreparedRow[][] = [];
  for (let i = 0; i < rows.length; i += AI_BATCH_SIZE)
    batches.push(rows.slice(i, i + AI_BATCH_SIZE));
  outcome.batches = batches.length;

  await pool(batches, CONCURRENCY, async (batch) => {
    const promptRows: PromptRow[] = batch.map((r, i) => ({
      n: i + 1,
      type: r.type,
      description: r.description,
      remittance: r.remittance,
      amount: r.amount,
      knownMerchant: r.merchant.brand ? { name: r.merchant.name, domain: r.merchant.domain } : null,
    }));
    const user = buildUserPrompt(promptRows, examples.pick(batch));

    let content: string | null = null;
    try {
      content = await complete(config, system, user, schema, 300 + batch.length * 120);
    } catch (err) {
      // Status and message only: the request echoes transaction text.
      const status = (err as { status?: number })?.status ?? "network";
      console.warn(`[ai] categorization batch failed (${status})`);
    }

    const answers = content ? parseAnswer(content, promptRows, categories.categories) : [];
    if (!content || !answers.length) outcome.failedBatches++;
    outcome.unanswered += batch.length - answers.length;

    for (const a of answers) {
      const row = batch[a.n - 1]!;
      // The model's name/domain only fill in what the brand table did not know.
      const merchant = row.merchant.brand
        ? row.merchant
        : {
            ...row.merchant,
            name: a.merchant ?? row.merchant.name,
            domain: a.domain ?? row.merchant.domain,
          };
      const d = decision({ ...row, merchant }, "ai", a.category, a.confidence, a.reason || "AI");
      outcome.decisions.set(row.ref, { ...d, model: config.model });
    }
  });

  return outcome;
}

/**
 * Asks the model for the brand name and domain behind merchant texts the
 * brand table does not know. Used by the merchant backfill. Never throws.
 */
export async function identifyMerchants(
  config: ModelConfig,
  texts: readonly string[],
): Promise<Array<{ name: string | null; domain: string | null } | null>> {
  const out: Array<{ name: string | null; domain: string | null } | null> = texts.map(() => null);
  const size = 50;
  const starts: number[] = [];
  for (let i = 0; i < texts.length; i += size) starts.push(i);

  await pool(starts, CONCURRENCY, async (start) => {
    const slice = texts.slice(start, start + size);
    const items = slice.map((text, i) => ({ n: i + 1, text }));
    try {
      const content = await complete(
        config,
        MERCHANT_SYSTEM_PROMPT,
        buildMerchantPrompt(items),
        null,
        200 + slice.length * 40,
      );
      const parsed = content ? parseMerchantAnswer(content, slice.length) : new Map();
      for (const [n, value] of parsed) out[start + n - 1] = value;
    } catch (err) {
      const status = (err as { status?: number })?.status ?? "network";
      console.warn(`[ai] merchant identification batch failed (${status})`);
    }
  });
  return out;
}
