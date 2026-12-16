/**
 * Offline evaluation of the categorization pipeline against a tracker's own
 * manual categories. Strictly read-only: it lists records and writes nothing,
 * neither to PocketBase nor to disk.
 *
 *   npx tsx --env-file-if-exists=.env scripts/eval-categorization.ts --tracker <id> \
 *     [--llm] [--provider litellm|jev] [--llm-limit 300]
 *
 * Needs POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL and POCKETBASE_ADMIN_PASSWORD.
 * With --llm (or --provider) the model is evaluated too, on the rows the
 * deterministic layers leave open: the provider the tracker's AI settings
 * choose, with the tracker's own keys and models, the environment
 * (LITELLM_* and TYPESAFE_*) as the default, as in the app. --provider
 * litellm|jev overrides the choice; run it once per provider to compare them
 * on the same rows.
 *
 * Ground truth is every row the user categorized (category_source manual, or
 * category_status confirmed). Each row is predicted leave-one-out: its own
 * category never feeds the rule, history or few-shot examples used for it.
 * Rules are simulated as "the latest other confirmed row of the merchant",
 * which is what correcting that row would have taught.
 */
import OpenAI from "openai";
import PocketBase from "pocketbase";

import { identifyMerchant } from "../src/lib/merchantKey";
import { decryptSecret, keysFrom } from "../src/server/secrets";
import {
  byBrand,
  byKeyword,
  CategoryIndex,
  type ConfirmedRow,
  type Decision,
  decision,
  ExamplePicker,
  prepare,
  type PreparedRow,
  REVIEW_THRESHOLD,
  vote,
  withoutAi,
} from "../src/server/services/ai/decide";
import { askJev } from "../src/server/services/ai/jev";
import { type AiOutcome, askModel } from "../src/server/services/ai/llm";
import {
  resolveAi,
  type ServerProviders,
  type TrackerProviders,
} from "../src/server/services/ai/resolve";
import type { AiProvider, DecisionSource, TransactionType } from "../src/shared/types";

interface Args {
  tracker: string;
  llm: boolean;
  /** Null: the tracker's own choice. */
  provider: AiProvider | null;
  llmLimit: number;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const tracker = get("--tracker");
  const provider = get("--provider") ?? null;
  if (
    !tracker ||
    !/^[a-z0-9]{15}$/.test(tracker) ||
    (provider !== null && provider !== "litellm" && provider !== "jev")
  ) {
    console.error(
      "usage: eval-categorization.ts --tracker <15-char id> [--llm] [--provider litellm|jev] [--llm-limit N]",
    );
    process.exit(2);
  }
  return {
    tracker,
    llm: argv.includes("--llm") || argv.includes("--provider"),
    provider,
    llmLimit: Number(get("--llm-limit") ?? 300),
  };
}

interface TxRecord {
  id: string;
  type: TransactionType;
  description: string;
  remittance?: string;
  amount: number;
  category: string;
  category_source: string;
  category_status?: string;
  transaction_date: string;
  updated: string;
}

const pct = (part: number, whole: number) =>
  whole ? `${((part / whole) * 100).toFixed(1)}%` : "n/a";

class Tally {
  answered = 0;
  correct = 0;
  add(isCorrect: boolean) {
    this.answered++;
    if (isCorrect) this.correct++;
  }
  line(label: string, of: number) {
    return `${label.padEnd(22)} coverage ${pct(this.answered, of).padStart(7)}   accuracy ${pct(
      this.correct,
      this.answered,
    ).padStart(7)}   (${this.correct}/${this.answered})`;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const url = process.env.POCKETBASE_URL;
  const email = process.env.POCKETBASE_ADMIN_EMAIL;
  const password = process.env.POCKETBASE_ADMIN_PASSWORD;
  if (!url || !email || !password) {
    console.error(
      "POCKETBASE_URL, POCKETBASE_ADMIN_EMAIL and POCKETBASE_ADMIN_PASSWORD are required",
    );
    process.exit(2);
  }

  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  await pb.collection("_superusers").authWithPassword(email, password);
  const byTracker = pb.filter("tracker = {:t}", { t: args.tracker });

  const [categoryRecords, rows] = await Promise.all([
    pb.collection("categories").getFullList<{
      name: string;
      type: TransactionType;
      description?: string;
    }>({
      filter: byTracker,
      batch: 500,
    }),
    pb.collection("transactions").getFullList<TxRecord>({
      filter: byTracker,
      sort: "transaction_date,created",
      batch: 500,
    }),
  ]);
  const categories = new CategoryIndex(categoryRecords);
  const norm = (c: string) => c.trim().toLowerCase();

  // ------------------------------------------------ merchant coverage, all rows
  const identities = rows.map((r) => identifyMerchant(r.description));
  const keyed = identities.filter((m) => m.key);
  const branded = identities.filter((m) => m.brand);
  console.log(`\nTracker ${args.tracker}: ${rows.length} transactions\n`);
  console.log("Merchant coverage (all rows)");
  console.log(`  rows with a merchant key   ${pct(keyed.length, rows.length)} (${keyed.length})`);
  console.log(
    `  rows with a curated brand  ${pct(branded.length, rows.length)} (${branded.length})`,
  );
  console.log(`  distinct descriptions      ${new Set(rows.map((r) => r.description)).size}`);
  console.log(`  distinct merchant keys     ${new Set(keyed.map((m) => m.key)).size}`);
  console.log(`  distinct curated brands    ${new Set(branded.map((m) => m.key)).size}`);

  // ---------------------------------------------------------- ground truth
  const truth = rows.filter(
    (r) => r.category_source === "manual" || r.category_status === "confirmed",
  );
  console.log(`\nGround truth: ${truth.length} user-categorized rows`);
  if (!truth.length) return;

  const prepared: PreparedRow[] = truth.map((r) =>
    prepare({
      ref: r.id,
      type: r.type,
      description: r.description,
      remittance: r.remittance,
      amount: r.amount,
      date: r.transaction_date,
    }),
  );
  const expected = new Map(truth.map((r) => [r.id, norm(r.category)]));

  // Per (type, key): the rows, latest first, for rule and history simulation.
  const bySlot = new Map<string, TxRecord[]>();
  truth.forEach((r, i) => {
    const key = prepared[i]!.merchant.key;
    if (!key) return;
    const slot = `${r.type}:${key}`;
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), r]);
  });
  for (const list of bySlot.values()) {
    list.sort((a, b) =>
      (b.transaction_date + b.updated).localeCompare(a.transaction_date + a.updated),
    );
  }

  const others = (row: PreparedRow) =>
    (bySlot.get(`${row.type}:${row.merchant.key}`) ?? []).filter((r) => r.id !== row.ref);

  const ruleFor = (row: PreparedRow): Decision | null => {
    if (!row.merchant.key || row.merchant.brand?.mixed) return null;
    const latest = others(row)[0];
    if (!latest || !categories.has(row.type, latest.category)) return null;
    return decision(row, "rule", norm(latest.category), 1, "simulated rule");
  };

  const historyFor = (row: PreparedRow): Decision | null => {
    if (!row.merchant.key) return null;
    const votes = new Map<string, number>();
    for (const r of others(row))
      votes.set(norm(r.category), (votes.get(norm(r.category)) ?? 0) + 1);
    const won = vote(votes);
    if (!won || !categories.has(row.type, won.category)) return null;
    return decision(row, "history", won.category, won.confidence, "history");
  };

  // ------------------------------------------------- each layer on its own
  const layers: Record<string, Tally> = {
    rule: new Tally(),
    history: new Tally(),
    brand: new Tally(),
    keyword: new Tally(),
  };
  for (const row of prepared) {
    const want = expected.get(row.ref)!;
    const picks: Record<string, Decision | null> = {
      rule: ruleFor(row),
      history: historyFor(row),
      brand: byBrand(row, categories),
      keyword: byKeyword(row, categories),
    };
    for (const [name, d] of Object.entries(picks)) if (d) layers[name]!.add(d.category === want);
  }
  console.log("\nEach layer alone (leave-one-out)");
  for (const [name, t] of Object.entries(layers)) console.log(`  ${t.line(name, truth.length)}`);

  // ---------------------------------------------------------- the cascade
  const final = new Map<string, Decision>();
  const open: PreparedRow[] = [];
  for (const row of prepared) {
    const d = ruleFor(row) ?? historyFor(row);
    if (d) final.set(row.ref, d);
    else open.push(row);
  }

  const ask = args.llm ? aiFor(args.provider, await trackerAi(pb, args.tracker)) : null;
  let aiNote = "AI not evaluated (pass --llm or --provider)";
  if (ask && "missing" in ask) {
    aiNote = `AI skipped: ${ask.missing} not set`;
  } else if (ask) {
    const asked = open.slice(0, args.llmLimit);
    const askedIds = new Set(asked.map((r) => r.ref));
    const confirmed: ConfirmedRow[] = truth
      .filter((r) => !askedIds.has(r.id))
      .map((r) => ({
        ref: r.id,
        type: r.type,
        description: r.description,
        category: norm(r.category),
      }));
    const started = Date.now();
    const outcome = await ask.run(asked, categories, new ExamplePicker(confirmed));
    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    for (const [ref, d] of outcome.decisions) final.set(ref, d);
    aiNote = `AI (${ask.label}): asked about ${asked.length} rows in ${seconds}s, ${outcome.unanswered} unanswered, ${outcome.failedBatches}/${outcome.batches} requests failed`;
  }
  for (const row of open) if (!final.has(row.ref)) final.set(row.ref, withoutAi(row, categories));

  const bySource = new Map<DecisionSource, Tally>();
  const byStatus = { suggested: new Tally(), review: new Tally() };
  const overall = new Tally();
  for (const row of prepared) {
    const d = final.get(row.ref)!;
    const ok = d.category === expected.get(row.ref);
    overall.add(ok);
    const t = bySource.get(d.source) ?? new Tally();
    t.add(ok);
    bySource.set(d.source, t);
    if (d.source !== "rule")
      byStatus[d.confidence >= REVIEW_THRESHOLD ? "suggested" : "review"].add(ok);
  }

  console.log(`\nFull pipeline\n  ${aiNote}`);
  for (const source of ["rule", "history", "ai", "brand", "keyword", "fallback"] as const) {
    const t = bySource.get(source);
    if (t) console.log(`  ${t.line(source, truth.length)}`);
  }
  console.log(`  ${overall.line("overall", truth.length)}`);
  console.log("\nConfidence calibration (automatic decisions)");
  console.log(`  ${byStatus.suggested.line(`>= ${REVIEW_THRESHOLD} (suggested)`, truth.length)}`);
  console.log(`  ${byStatus.review.line(`< ${REVIEW_THRESHOLD} (review)`, truth.length)}`);
}

type Ask = (
  rows: PreparedRow[],
  categories: CategoryIndex,
  examples: ExamplePicker,
) => Promise<AiOutcome>;

interface SettingsRecord {
  ai_provider?: string;
  ai_base_url?: string;
  ai_api_key?: string;
  ai_model?: string;
  jev_api_key?: string;
  jev_model?: string;
}

/** The tracker's AI settings with its keys decrypted, as the app reads them. */
async function trackerAi(pb: PocketBase, tracker: string): Promise<TrackerProviders> {
  const r = await pb
    .collection("tracker_settings")
    .getFirstListItem<SettingsRecord>(pb.filter("tracker = {:t}", { t: tracker }))
    .catch(() => ({}) as SettingsRecord);
  const keys = keysFrom(process.env);
  const reveal = (stored?: string) => (stored ? decryptSecret(stored, keys) : null);
  const provider = r.ai_provider === "litellm" || r.ai_provider === "jev" ? r.ai_provider : "auto";
  return {
    provider,
    litellm: {
      baseUrl: r.ai_base_url || null,
      apiKey: reveal(r.ai_api_key),
      model: r.ai_model || null,
    },
    jev: { apiKey: reveal(r.jev_api_key), model: r.jev_model || null },
  };
}

const server: ServerProviders = {
  litellm: {
    baseUrl: process.env.LITELLM_BASE_URL || null,
    apiKey: process.env.LITELLM_API_KEY || null,
    model: process.env.LITELLM_MODEL || null,
  },
  jev: {
    apiKey: process.env.TYPESAFE_API_KEY || null,
    model: process.env.TYPESAFE_MODEL || "jev-latest",
    baseUrl: process.env.TYPESAFE_BASE_URL || "https://api.typesafe.ai",
  },
};

/** The model to evaluate: `--provider`, else the tracker's choice; or what is missing. */
function aiFor(
  override: Args["provider"],
  tracker: TrackerProviders,
): { label: string; run: Ask } | { missing: string } {
  const resolved = resolveAi({ ...tracker, provider: override ?? tracker.provider }, server);
  const provider = override ?? resolved.primary;
  if (provider === "jev") {
    if (!resolved.jev) return { missing: "a Jev key (tracker settings or TYPESAFE_API_KEY)" };
    const { config, keySource } = resolved.jev;
    return {
      label: `jev ${config.model}, ${keySource} key`,
      run: (...a) => askJev(config, ...a),
    };
  }
  if (!resolved.litellm) {
    return { missing: "a LiteLLM endpoint (tracker settings or LITELLM_BASE_URL/LITELLM_API_KEY)" };
  }
  const { endpoint, keySource } = resolved.litellm;
  const client = new OpenAI({
    baseURL: endpoint.baseURL,
    apiKey: endpoint.apiKey,
    timeout: 60_000,
    maxRetries: 2,
  });
  return {
    label: `litellm ${endpoint.model}, ${keySource} key`,
    run: (...a) => askModel({ client, model: endpoint.model }, ...a),
  };
}

main().catch((err) => {
  console.error("eval failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
