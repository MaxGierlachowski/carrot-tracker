/**
 * The categorization pipeline against a live PocketBase, with a mocked model.
 *
 * Skipped unless POCKETBASE_URL and superuser credentials are set, so
 * `npm run ci` stays hermetic. Creates its own users and trackers and deletes
 * them afterwards.
 */
import type OpenAI from "openai";
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Types only: the modules themselves load after the environment check.
import type * as Repo from "../../repositories/categorization";
import type * as DecisionLog from "../../repositories/categorizationLog";
import type * as Backfill from "../merchants/backfill";
import type * as Feedback from "./feedback";
import type * as Groups from "./groups";
import type * as Pipeline from "./pipeline";

const URL = process.env.POCKETBASE_URL;
const EMAIL = process.env.POCKETBASE_ADMIN_EMAIL;
const PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD;
const live = Boolean(URL && EMAIL && PASSWORD);

/** Answers every row with "food" at 0.9, and records what it was asked. */
const prompts: string[] = [];
const fakeModel = {
  chat: {
    completions: {
      create: vi.fn(async (body: { messages: Array<{ content: string }> }) => {
        const prompt = body.messages[1]!.content;
        prompts.push(prompt);
        const ids = [...prompt.matchAll(/^(\d+)\. type:/gm)].map((m) => Number(m[1]));
        const results = ids.map((id) => ({
          id,
          category: "food",
          confidence: 0.9,
          merchant: null,
          domain: null,
          reason: "test",
        }));
        return { choices: [{ message: { content: JSON.stringify({ results }) } }] };
      }),
    },
  },
} as unknown as OpenAI;

vi.mock("./client", () => ({
  getTrackerAi: vi.fn(async () => ({
    jev: null,
    client: fakeModel,
    model: "fake-model",
    customInstructions: null,
    status: "ok",
  })),
  createClient: vi.fn(),
  serverAi: {},
}));

describe.skipIf(!live)("categorization pipeline (live PocketBase)", () => {
  let admin: PocketBase;
  const created: { users: string[]; trackers: string[] } = { users: [], trackers: [] };

  async function makeUser(name: string) {
    const stamp = `${Date.now()}${Math.round(Math.random() * 1e6)}`;
    const email = `ai-${name}+${stamp}@example.test`;
    const user = await admin.collection("users").create({
      email,
      password: "ai-test-password",
      passwordConfirm: "ai-test-password",
      verified: true,
    });
    created.users.push(user.id);
    const pb = new PocketBase(URL);
    pb.autoCancellation(false);
    await pb.collection("users").authWithPassword(email, "ai-test-password");
    const tracker = await admin
      .collection("trackers")
      .create({ name: `AI ${name}`, created_by: user.id });
    created.trackers.push(tracker.id);
    await admin
      .collection("tracker_memberships")
      .create({ tracker: tracker.id, user: user.id, role: "owner" });
    for (const [n, type] of [
      ["food", "expense"],
      ["groceries", "expense"],
      ["bills", "expense"],
      ["shopping", "expense"],
      ["other", "expense"],
      ["salary", "income"],
      ["other", "income"],
    ]) {
      await admin.collection("categories").create({ tracker: tracker.id, name: n, type });
    }
    await admin.collection("tracker_settings").create({ tracker: tracker.id, ai_enabled: true });
    return { pb, userId: user.id, trackerId: tracker.id };
  }

  async function addRow(
    ctx: { pb: PocketBase; userId: string; trackerId: string },
    description: string,
    category: string,
    source: string,
    type = "expense",
  ) {
    const rec = await ctx.pb.collection("transactions").create({
      tracker: ctx.trackerId,
      user: ctx.userId,
      type,
      description,
      amount: 12.34,
      category,
      category_source: source,
      transaction_date: "2026-11-02",
    });
    return rec.id as string;
  }

  let alice: Awaited<ReturnType<typeof makeUser>>;
  let bob: Awaited<ReturnType<typeof makeUser>>;
  let pipeline: typeof Pipeline;
  let groups: typeof Groups;
  let feedback: typeof Feedback;
  let repo: typeof Repo;
  let decisionLog: typeof DecisionLog;
  let backfill: typeof Backfill;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    admin = new PocketBase(URL);
    admin.autoCancellation(false);
    await admin.collection("_superusers").authWithPassword(EMAIL!, PASSWORD!);
    pipeline = await import("./pipeline");
    groups = await import("./groups");
    feedback = await import("./feedback");
    repo = await import("../../repositories/categorization");
    decisionLog = await import("../../repositories/categorizationLog");
    backfill = await import("../merchants/backfill");

    alice = await makeUser("alice");
    bob = await makeUser("bob");
    ids.rewe1 = await addRow(
      alice,
      "Kartenzahlung REWE Markt GmbH Berlin 4711",
      "other",
      "keyword",
    );
    ids.rewe2 = await addRow(alice, "REWE SAGT DANKE 0815", "other", "keyword");
    ids.rewe3 = await addRow(alice, "CRV*REWE 1234", "food", "ai");
    ids.kraus = await addRow(alice, "Backhaus Kraus 4711 Muenchen", "food", "manual");
    ids.kraus2 = await addRow(alice, "Kartenzahlung Backhaus Kraus GmbH", "other", "keyword");
    ids.sperl = await addRow(alice, "Kartenzahlung Cafe Sperl Wien", "other", "keyword");
    ids.voda = await addRow(alice, "SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234", "other", "keyword");
    ids.bobRewe = await addRow(bob, "REWE SAGT DANKE 0815", "other", "keyword");
  }, 60_000);

  afterAll(async () => {
    for (const t of created.trackers)
      await admin
        .collection("trackers")
        .delete(t)
        .catch(() => {});
    for (const u of created.users)
      await admin
        .collection("users")
        .delete(u)
        .catch(() => {});
  });

  it("categorizes with history first, the model for the rest, and logs every decision", async () => {
    const out = await pipeline.categorizeTransactions(
      alice.pb,
      admin,
      alice.userId,
      alice.trackerId,
      [
        ids.kraus2!,
        ids.sperl!,
        ids.kraus!, // confirmed: left out
        ids.bobRewe!, // another tracker's row: left out
      ],
    );
    expect(out.rows.map((r) => r.id).sort()).toEqual([ids.kraus2, ids.sperl].sort());
    expect(out.aiStatus).toBe("ok");
    const bySource = Object.fromEntries(out.rows.map((r, i) => [r.id, out.decisions[i]!.source]));
    expect(bySource).toEqual({ [ids.kraus2!]: "history", [ids.sperl!]: "ai" });
    expect(prompts.join("\n")).not.toMatch(/Kraus/);

    const sperl = (await repo.getRows(alice.pb, alice.trackerId, [ids.sperl!]))[0]!;
    expect(sperl).toMatchObject({
      category: "food",
      categorySource: "ai",
      categoryStatus: "suggested",
    });
    expect(sperl.merchantId).toBeTruthy();

    const log = await decisionLog.forTransactions(admin, [ids.sperl!, ids.kraus2!]);
    expect(log.get(ids.sperl!)).toMatchObject({ source: "ai", model: "fake-model" });
    expect(log.get(ids.kraus2!)).toMatchObject({ source: "history" });
  });

  it("a correction confirms the row, learns a rule and is logged as a miss", async () => {
    const result = await feedback.confirmCategories(
      alice.pb,
      admin,
      alice.trackerId,
      [{ id: ids.rewe1!, category: "groceries" }],
      alice.userId,
    );
    expect(result).toEqual({ confirmed: [ids.rewe1], rules: ["rewe"] });
    const rules = await repo.rules.list(alice.pb, alice.trackerId);
    expect(rules).toEqual([
      expect.objectContaining({ merchantKey: "rewe", category: "groceries" }),
    ]);
    const log = await decisionLog.forTransactions(admin, [ids.rewe1!]);
    expect(log.get(ids.rewe1!)).toMatchObject({
      category: "other",
      correctedCategory: "groceries",
    });
  });

  it("applies a correction to the merchant's other unconfirmed rows on request", async () => {
    const preview = await feedback.applyToSimilar(alice.pb, alice.trackerId, ids.rewe1!, true);
    expect(preview).toMatchObject({ merchantKey: "rewe", count: 2, dryRun: true });
    expect(preview!.ids.sort()).toEqual([ids.rewe2, ids.rewe3].sort());

    await feedback.applyToSimilar(alice.pb, alice.trackerId, ids.rewe1!, false);
    const rows = await repo.getRows(alice.pb, alice.trackerId, [ids.rewe2!, ids.rewe3!]);
    for (const r of rows) {
      expect(r).toMatchObject({
        category: "groceries",
        categorySource: "manual",
        categoryStatus: "confirmed",
      });
    }
    // Bob's REWE row is another tracker's and untouched.
    const bobRow = await admin.collection("transactions").getOne(ids.bobRewe!);
    expect(bobRow.category).toBe("other");
  });

  it("rules apply first to new rows, and stay inside their tracker", async () => {
    const [alicePick] = await pipeline
      .categorizeNew(alice.pb, admin, alice.trackerId, [
        { ref: "0", type: "expense", description: "REWE Markt 0815 Koeln", amount: 5 },
      ])
      .then((r) => r.picks);
    expect(alicePick).toMatchObject({
      category: "groceries",
      categorySource: "manual",
      categoryStatus: "confirmed",
    });

    const [bobPick] = await pipeline
      .categorizeNew(bob.pb, admin, bob.trackerId, [
        { ref: "0", type: "expense", description: "REWE Markt 0815 Koeln", amount: 5 },
      ])
      .then((r) => r.picks);
    expect(bobPick!.decision.source).not.toBe("rule");
    expect(await bob.pb.collection("category_rules").getFullList()).toEqual([]);
  });

  it("learnFromCorrection never touches rows of another tracker", async () => {
    const result = await feedback.learnFromCorrection(alice.trackerId, [ids.bobRewe!], "bills");
    expect(result.confirmed).toEqual([]);
    const bobRow = await admin.collection("transactions").getOne(ids.bobRewe!);
    expect(bobRow.category).toBe("other");
  });

  it("learnFromCorrection accepts a category id", async () => {
    const bills = await admin
      .collection("categories")
      .getFirstListItem(`tracker = "${alice.trackerId}" && name = "bills" && type = "expense"`);
    const result = await feedback.learnFromCorrection(alice.trackerId, [ids.voda!], bills.id);
    expect(result.rules).toEqual(["vodafone"]);
    const row = (await repo.getRows(alice.pb, alice.trackerId, [ids.voda!]))[0]!;
    expect(row).toMatchObject({
      category: "bills",
      categorySource: "manual",
      categoryStatus: "confirmed",
    });
  });

  it("categorize-all never changes confirmed rows and reports counts", async () => {
    const before = await repo.listConfirmed(alice.pb, alice.trackerId);
    const result = await pipeline.categorizeAll(alice.pb, admin, alice.userId, alice.trackerId);
    const after = await repo.listConfirmed(alice.pb, alice.trackerId);
    expect(after.map((r) => [r.id, r.category]).sort()).toEqual(
      before.map((r) => [r.id, r.category]).sort(),
    );
    expect(result.skipped).toBe(before.length);
    expect(result.processed).toBe(7 - before.length);
    expect(result.aiStatus).not.toBe("failed");
  });

  it("the merchant backfill links every row by key and reports brands", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("png", { status: 200, headers: { "content-type": "image/png" } }),
    );
    const result = await backfill.backfillMerchants(alice.pb, admin, alice.trackerId, {
      useAi: false,
      fetchImpl,
    });
    expect(result.processed).toBe(7);
    expect(result.remaining).toBe(0);
    // REWE x3, Vodafone: brand rows with a domain.
    expect(result.rowsWithBrand).toBe(4);
    const rows = await repo.getRows(alice.pb, alice.trackerId, [
      ids.rewe1!,
      ids.rewe2!,
      ids.rewe3!,
    ]);
    expect(new Set(rows.map((r) => r.merchantId)).size).toBe(1);

    const again = await backfill.backfillMerchants(alice.pb, admin, alice.trackerId, {
      useAi: false,
      fetchImpl,
    });
    expect(again.updated).toBe(0);
  });
  it("open groups list only unconfirmed rows of this tracker", async () => {
    const open = await groups.listOpenGroups(alice.pb, alice.trackerId);
    const confirmed = new Set(
      (await repo.listConfirmed(alice.pb, alice.trackerId)).map((r) => r.id),
    );
    for (const g of open) {
      expect(g.ids.some((id) => confirmed.has(id))).toBe(false);
      expect(g.count).toBe(g.ids.length);
    }
  });

  it("a fresh categorize-all decides confirmed rows anew", async () => {
    const result = await pipeline.categorizeAll(alice.pb, admin, alice.userId, alice.trackerId, {
      fresh: true,
    });
    expect(result.processed).toBe(7);
    expect(result.skipped).toBe(0);
    expect(result.bySource.rule).toBe(0);
    expect(result.bySource.history).toBe(0);
  });
});
