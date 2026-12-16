/**
 * Live tests for adding a booking to a series and merging two series. Skipped
 * unless POCKETBASE_URL and a superuser are set (see transactions.test.ts).
 */
import PocketBase from "pocketbase";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as recurringRepo from "../repositories/recurring";
import * as transactionsRepo from "../repositories/transactions";
import { assignToSeries, mergeSeries } from "./recurring";

const URL = process.env.POCKETBASE_URL;
const EMAIL = process.env.POCKETBASE_ADMIN_EMAIL;
const PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD;

describe.skipIf(!(URL && EMAIL && PASSWORD))("merging series (live PocketBase)", () => {
  let pb: PocketBase;
  let trackerId: string;
  let userId: string;

  beforeAll(async () => {
    pb = new PocketBase(URL);
    pb.autoCancellation(false);
    await pb.collection("_superusers").authWithPassword(EMAIL!, PASSWORD!);
    const stamp = Date.now();
    const user = await pb.collection("users").create({
      email: `merge+${stamp}@example.test`,
      password: "merge-test-password",
      passwordConfirm: "merge-test-password",
      verified: true,
    });
    userId = user.id;
    trackerId = (
      await pb.collection("trackers").create({ name: `Merge ${stamp}`, created_by: userId })
    ).id;
  });

  afterAll(async () => {
    await pb
      .collection("trackers")
      .delete(trackerId)
      .catch(() => {});
    await pb
      .collection("users")
      .delete(userId)
      .catch(() => {});
  });

  const series = (description: string, startDate: string, endDate: string | null = null) =>
    recurringRepo.create(pb, {
      trackerId,
      userId,
      type: "expense",
      description,
      amount: 9.99,
      category: "subscriptions",
      frequency: "monthly",
      startDate,
      endDate,
    });

  const row = (date: string, description: string, extra: transactionsRepo.TransactionPatch = {}) =>
    transactionsRepo.create(pb, {
      trackerId,
      userId,
      type: "expense",
      description,
      amount: 9.99,
      category: "other",
      categorySource: "ai",
      date,
      ...extra,
    });

  const rowsOf = (recurringId: string) =>
    transactionsRepo.listAll(pb, { trackerId, recurringId }, { expand: false });

  it("adds a missed booking and drops the placeholder it paid", async () => {
    const t = await series("Spotify", "2026-01-05");
    const ph = await row("2026-03-05", "Spotify", { recurringId: t.id, generated: true });
    const booking = await row("2026-03-06", "PAYPAL *SPOTIFYAB");

    expect(await assignToSeries(pb, trackerId, booking, t)).toEqual({ replaced: 1 });

    const rows = await rowsOf(t.id);
    expect(rows.map((r) => r.id)).toEqual([booking.id]);
    expect(rows[0]!.category).toBe("subscriptions");
    expect(await transactionsRepo.getById(pb, ph.id)).toBeNull();
    expect((await recurringRepo.getById(pb, t.id))!.aliases).toEqual(["PAYPAL *SPOTIFYAB"]);
  });

  it("merges two series without counting a payment twice or losing a booking", async () => {
    const keep = await series("Disney Plus", "2026-03-01");
    const source = await series("DISNEY PLUS GMBH", "2026-01-01", "2026-03-31");
    const s1 = await row("2026-01-01", "DISNEY PLUS GMBH", {
      recurringId: source.id,
      externalId: "ext-disney-1",
    });
    const s2 = await row("2026-02-01", "DISNEY PLUS GMBH", {
      recurringId: source.id,
      reconciled: true,
    });
    const sPh = await row("2026-03-01", "DISNEY PLUS GMBH", {
      recurringId: source.id,
      generated: true,
    });
    const k1 = await row("2026-03-02", "Disney Plus", { recurringId: keep.id, reconciled: true });

    const result = await mergeSeries(pb, trackerId, keep, source);

    expect(result).toMatchObject({ moved: 2, removed: 1, detached: 0 });
    expect((await rowsOf(keep.id)).map((r) => r.id).sort()).toEqual([s1.id, s2.id, k1.id].sort());
    expect(await transactionsRepo.getById(pb, sPh.id)).toBeNull();
    expect(await recurringRepo.getById(pb, source.id)).toBeNull();
    expect(result.template.startDate).toBe("2026-01-01");
    expect(result.template.generateFrom).toBe("2026-03-01");
    expect(result.template.aliases).toEqual([]);
  });

  it("refuses to merge an income into an expense", async () => {
    const a = await series("Gym", "2026-01-01");
    const b = await recurringRepo.create(pb, {
      trackerId,
      userId,
      type: "income",
      description: "Salary",
      amount: 100,
      category: "salary",
      frequency: "monthly",
      startDate: "2026-01-01",
    });
    await expect(mergeSeries(pb, trackerId, a, b)).rejects.toThrow(/same direction/);
  });
});
