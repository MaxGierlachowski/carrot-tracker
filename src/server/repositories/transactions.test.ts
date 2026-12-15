/**
 * Integration tests for the transactions repository, run against a live
 * PocketBase.
 *
 * Skipped automatically when POCKETBASE_URL is unset, so `npm run ci` stays
 * hermetic; run them with a local instance up:
 *
 *   docker compose up -d pocketbase && npm run pb:sync
 *   POCKETBASE_URL=http://127.0.0.1:8090 npm test
 */
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as transactions from "./transactions";

const URL = process.env.POCKETBASE_URL;
const EMAIL = process.env.POCKETBASE_ADMIN_EMAIL;
const PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD;

const live = Boolean(URL && EMAIL && PASSWORD);

describe.skipIf(!live)("transactions repository (live PocketBase)", () => {
  let pb: PocketBase;
  let trackerId: string;
  let userId: string;

  beforeAll(async () => {
    pb = new PocketBase(URL);
    pb.autoCancellation(false);
    await pb.collection("_superusers").authWithPassword(EMAIL!, PASSWORD!);

    const stamp = Date.now();
    const user = await pb.collection("users").create({
      email: `repo+${stamp}@example.test`,
      password: "repo-test-password",
      passwordConfirm: "repo-test-password",
      verified: true,
    });
    userId = user.id;

    const tracker = await pb
      .collection("trackers")
      .create({ name: `Repo ${stamp}`, created_by: userId });
    trackerId = tracker.id;
    await pb
      .collection("tracker_memberships")
      .create({ tracker: trackerId, user: userId, role: "owner" });
  });

  afterAll(async () => {
    if (trackerId)
      await pb
        .collection("trackers")
        .delete(trackerId)
        .catch(() => {});
    if (userId)
      await pb
        .collection("users")
        .delete(userId)
        .catch(() => {});
  });

  const base = () => ({
    trackerId,
    userId,
    type: "expense" as const,
    description: "Test row",
    amount: 12.34,
    category: "food",
    date: "2026-04-01",
  });

  it("creates and reads back a normalized transaction", async () => {
    const created = await transactions.create(pb, base());
    expect(created.id).toMatch(/^[a-z0-9]{15}$/);
    expect(created.amount).toBe(12.34);
    expect(created.date).toBe("2026-04-01");
    expect(created.categorySource).toBe("manual");
    // Absent relations normalize to null rather than PocketBase's empty string.
    expect(created.accountId).toBeNull();
    expect(created.merchant).toBeNull();
    expect(created.recurringId).toBeNull();

    const fetched = await transactions.getById(pb, created.id);
    expect(fetched?.description).toBe("Test row");
  });

  it("returns null for a missing id instead of throwing", async () => {
    expect(await transactions.getById(pb, "doesnotexist000")).toBeNull();
  });

  it("filters by date range, type and search", async () => {
    await transactions.create(pb, { ...base(), description: "Aldi run", date: "2026-05-10" });
    await transactions.create(pb, {
      ...base(),
      type: "income",
      description: "Salary",
      category: "salary",
      date: "2026-05-11",
    });

    const may = await transactions.list(pb, {
      trackerId,
      startDate: "2026-05-01",
      endDate: "2026-05-31",
    });
    expect(may.total).toBe(2);

    const income = await transactions.list(pb, { trackerId, type: "income" });
    expect(income.items.every((t) => t.type === "income")).toBe(true);

    const search = await transactions.list(pb, { trackerId, search: "aldi" });
    expect(search.items.map((t) => t.description)).toContain("Aldi run");
  });

  it("treats LIKE wildcards in a search term as literal text", async () => {
    const all = await transactions.count(pb, { trackerId });
    const wildcard = await transactions.count(pb, { trackerId, search: "%" });
    // A raw `%` would match everything if it reached the LIKE unescaped.
    expect(wildcard).toBeLessThan(all);
  });

  it("counts without fetching rows", async () => {
    const total = await transactions.count(pb, { trackerId });
    expect(total).toBeGreaterThan(0);
  });

  it("bulk-creates and skips duplicate recurring occurrences", async () => {
    const template = await pb.collection("recurring_templates").create({
      tracker: trackerId,
      user: userId,
      type: "expense",
      description: "Gym",
      amount: 30,
      category: "health",
      frequency: "monthly",
      start_date: "2026-06-01",
      excluded_dates: [],
    });

    const rows = ["2026-06-01", "2026-07-01", "2026-08-01"].map((date) => ({
      ...base(),
      description: "Gym",
      amount: 30,
      category: "health",
      date,
      recurringId: template.id,
    }));

    const first = await transactions.createMany(pb, rows);
    expect(first).toMatchObject({ created: 3, skippedDuplicates: 0 });
    expect(first.ids).toHaveLength(3);
    expect(first.ids.every((id) => typeof id === "string" && id.length === 15)).toBe(true);

    // Re-running the same materialization must be a no-op, not an error.
    const second = await transactions.createMany(pb, rows);
    expect(second).toEqual({ created: 0, skippedDuplicates: 3, ids: [null, null, null] });

    const existing = await transactions.findExistingOccurrences(
      pb,
      [template.id],
      "2026-06-01",
      "2026-08-31",
    );
    expect(existing.has(`${template.id}:2026-07-01`)).toBe(true);
    expect(existing.has(`${template.id}:2026-09-01`)).toBe(false);

    // Deleting the template cascades to the rows it generated.
    await pb.collection("recurring_templates").delete(template.id);
    expect(await transactions.count(pb, { trackerId, recurringId: template.id })).toBe(0);
  });

  it("updates and bulk-updates", async () => {
    const t = await transactions.create(pb, { ...base(), description: "To edit" });
    const updated = await transactions.update(pb, t.id, { amount: 99.99, reconciled: true });
    expect(updated.amount).toBe(99.99);
    expect(updated.reconciled).toBe(true);

    const changed = await transactions.updateWhere(
      pb,
      { trackerId, category: "food" },
      { categorySource: "ai" },
    );
    expect(changed).toBeGreaterThan(0);
    const food = await transactions.list(pb, { trackerId, category: "food" });
    expect(food.items.every((x) => x.categorySource === "ai")).toBe(true);
  });

  it("deletes by id and by filter", async () => {
    const t = await transactions.create(pb, { ...base(), category: "sweep", date: "2026-11-01" });
    await transactions.remove(pb, t.id);
    expect(await transactions.getById(pb, t.id)).toBeNull();

    await transactions.createMany(pb, [
      { ...base(), category: "sweep", date: "2026-11-02" },
      { ...base(), category: "sweep", date: "2026-11-03" },
    ]);
    expect(await transactions.removeWhere(pb, { trackerId, category: "sweep" })).toBe(2);
    expect(await transactions.count(pb, { trackerId, category: "sweep" })).toBe(0);
  });

  it("paginates with a stable sort", async () => {
    const page1 = await transactions.list(pb, { trackerId }, { page: 1, perPage: 2 });
    const page2 = await transactions.list(pb, { trackerId }, { page: 2, perPage: 2 });
    expect(page1.items).toHaveLength(2);
    expect(page1.perPage).toBe(2);
    const overlap = page1.items.filter((a) => page2.items.some((b) => b.id === a.id));
    expect(overlap).toHaveLength(0);
  });

  it("expands the merchant relation into a nested object", async () => {
    const merchant = await pb
      .collection("merchants")
      .create({ name: `Merch ${Date.now()}`, domain: "example.com", logo_url: "" });
    const t = await transactions.create(pb, { ...base(), merchantId: merchant.id });
    expect(t.merchant?.domain).toBe("example.com");
    // An empty logo_url normalizes to null rather than "".
    expect(t.merchant?.logoUrl).toBeNull();
  });
});
