/**
 * Recurring series against a live PocketBase: materialization, merging bank
 * bookings into projections, conversion, edits and deletes, totals.
 *
 * Skipped when POCKETBASE_URL is unset, so `npm run ci` stays hermetic:
 *
 *   POCKETBASE_URL=http://127.0.0.1:8090 npm test
 *
 * Dates are relative to today, because materialization stops at today.
 */
import PocketBase from "pocketbase";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { shiftDays } from "@/lib/dates";
import type { ParsedTransaction } from "@/lib/parsers/types";
import { parts } from "@/lib/recurring/dates";
import type { RecurringTemplate, Transaction } from "@/shared/types";

import * as recurringRepo from "../repositories/recurring";
import * as transactionsRepo from "../repositories/transactions";
import { todayIso } from "./banking/window";
import { matchStatement, mergeBooking } from "./matching";
import { convertToRecurring, deleteSeries, materialize, upcoming, updateSeries } from "./recurring";
import { acceptSuggestion, dismissSuggestion, listSuggestions } from "./recurringSuggestions";
import { summarize } from "./reports";

const URL = process.env.POCKETBASE_URL;
const EMAIL = process.env.POCKETBASE_ADMIN_EMAIL;
const PASSWORD = process.env.POCKETBASE_ADMIN_PASSWORD;
const live = Boolean(URL && EMAIL && PASSWORD);

const TODAY = todayIso();
// Payments fall on today's day of the month, so the last one is about a month old whatever the date.
// Fixed days early in the month were more than 1.5 periods old late in the month, and the detection
// treats such a subscription as ended.
const DAY = Math.max(2, Math.min(Number(TODAY.slice(8, 10)), 28));

/** The same day-of-month `monthsBack` months ago, clamped to the month. */
function monthsAgo(monthsBack: number, day: number): string {
  const { year, month } = parts(TODAY);
  const m = year * 12 + (month - 1) - monthsBack;
  const y = Math.floor(m / 12);
  const mm = (m % 12) + 1;
  const last = new Date(Date.UTC(y, mm, 0)).getUTCDate();
  return `${y}-${String(mm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

describe.skipIf(!live)("recurring reconciliation (live PocketBase)", () => {
  let pb: PocketBase;
  let userId: string;
  let trackerId: string;
  let accountId: string;
  let ext = 0;
  const trackers: string[] = [];

  beforeAll(async () => {
    pb = new PocketBase(URL);
    pb.autoCancellation(false);
    await pb.collection("_superusers").authWithPassword(EMAIL!, PASSWORD!);
    const stamp = Date.now();
    const user = await pb.collection("users").create({
      email: `recurring+${stamp}@example.test`,
      password: "recurring-test-password",
      passwordConfirm: "recurring-test-password",
      verified: true,
    });
    userId = user.id;
  });

  beforeEach(async () => {
    // A fresh tracker per test, so totals and suggestions see only its rows.
    const tracker = await pb
      .collection("trackers")
      .create({ name: `Recurring ${Date.now()}`, created_by: userId });
    trackerId = tracker.id;
    trackers.push(trackerId);
    await pb
      .collection("tracker_memberships")
      .create({ tracker: trackerId, user: userId, role: "owner" });
    accountId = (await pb.collection("accounts").create({ tracker: trackerId, name: "Giro" })).id;
  });

  afterAll(async () => {
    for (const id of trackers) {
      await pb
        .collection("trackers")
        .delete(id)
        .catch(() => {});
    }
    if (userId)
      await pb
        .collection("users")
        .delete(userId)
        .catch(() => {});
  });

  const ctx = () => ({ trackerId, userId });

  const series = (over: Partial<recurringRepo.RecurringInsert> = {}) =>
    recurringRepo.create(pb, {
      trackerId,
      userId,
      type: "expense",
      description: "Netflix",
      amount: 12.99,
      category: "entertainment",
      frequency: "monthly",
      startDate: monthsAgo(3, 14),
      accountId,
      ...over,
    });

  const bankRow = (date: string, description: string, amount = 12.99, over = {}) =>
    transactionsRepo.create(pb, {
      trackerId,
      userId,
      type: "expense",
      description,
      amount,
      category: "other",
      categorySource: "ai",
      date,
      accountId,
      reconciled: true,
      externalId: `ext-${Date.now()}-${++ext}`,
      ...over,
    });

  const rowsOf = (t: RecurringTemplate): Promise<Transaction[]> =>
    transactionsRepo.listAll(pb, { trackerId, recurringId: t.id }, { expand: false });

  it("generates due occurrences up to today and never ahead of it", async () => {
    const t = await series();
    await materialize(pb, trackerId, userId);
    const rows = await rowsOf(t);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.every((r) => r.date <= TODAY && r.generated)).toBe(true);

    // Idempotent.
    await materialize(pb, trackerId, userId);
    expect(await rowsOf(t)).toHaveLength(rows.length);
  });

  it("Netflix booked two days late merges into the projection instead of doubling", async () => {
    const t = await series();
    await materialize(pb, trackerId, userId);
    const projected = (await rowsOf(t)).find((r) => r.date === monthsAgo(1, 14))!;
    const bookingDate = shiftDays(projected.date, 2);

    const booking: ParsedTransaction = {
      date: bookingDate,
      description: "NETFLIX INTERNATIONAL B.V.",
      amount: -12.99,
    };
    const result = await matchStatement(pb, trackerId, [booking], accountId, {
      includeUnassigned: true,
      onlyUnsynced: true,
    });
    expect(result.matched).toHaveLength(1);
    expect(result.matched[0]!.matched!.id).toBe(projected.id);

    await mergeBooking(pb, trackerId, projected, {
      date: bookingDate,
      amount: 12.99,
      description: booking.description,
      externalId: "nflx-1",
      accountId,
    });
    const after = await rowsOf(t);
    const merged = after.find((r) => r.id === projected.id)!;
    expect(merged).toMatchObject({
      date: bookingDate,
      description: "NETFLIX INTERNATIONAL B.V.",
      category: "entertainment",
      synced: true,
      generated: false,
    });
    // The late booking accounts for the occurrence: no new projection on the 14th.
    await materialize(pb, trackerId, userId);
    expect(await rowsOf(t)).toHaveLength(after.length);
  });

  it("a price increase merges and the series follows it", async () => {
    const t = await series();
    await materialize(pb, trackerId, userId);
    const rows = await rowsOf(t);
    const latest = rows[rows.length - 1]!;
    await mergeBooking(pb, trackerId, latest, {
      date: latest.date,
      amount: 13.99,
      description: "NETFLIX.COM",
      externalId: "nflx-price",
    });
    expect((await recurringRepo.getById(pb, t.id))!.amount).toBe(13.99);
  });

  it("converting an off-grid history (15th, 16th, 14th) creates no phantom rows", async () => {
    const history = [
      await bankRow(monthsAgo(4, 15), "PayPal Europe S.a.r.l. et Cie S.C.A 1043/NETFLIX"),
      await bankRow(monthsAgo(3, 16), "PayPal Europe S.a.r.l. et Cie S.C.A 1043/NETFLIX"),
      await bankRow(monthsAgo(2, 14), "PayPal Europe S.a.r.l. et Cie S.C.A 1043/NETFLIX"),
      await bankRow(monthsAgo(1, 16), "PayPal Europe S.a.r.l. et Cie S.C.A 1043/NETFLIX"),
    ];
    const { template, attached } = await convertToRecurring(
      pb,
      {
        ...ctx(),
        type: "expense",
        description: "Netflix",
        amount: 12.99,
        category: "entertainment",
        frequency: "monthly",
        // The dialog's default used to be the earliest row, off the 14th grid.
        startDate: monthsAgo(4, 15),
        accountId,
      },
      history,
    );
    expect(attached).toBe(4);

    await materialize(pb, trackerId, userId);
    const rows = await rowsOf(template);
    const generated = rows.filter((r) => r.generated);
    // Only the current month can still be generated; nothing next to history.
    expect(generated.every((g) => g.date > monthsAgo(1, 16))).toBe(true);
    expect(rows.length).toBeLessThanOrEqual(5);
  });

  it("editing the schedule keeps bank rows and regenerates only projections", async () => {
    const t = await series({ startDate: monthsAgo(4, 14) });
    await materialize(pb, trackerId, userId);
    const before = await rowsOf(t);
    // One occurrence was booked by the bank, two days off the grid.
    const target = before[1]!;
    await mergeBooking(pb, trackerId, target, {
      date: shiftDays(target.date, 2),
      amount: 12.99,
      description: "NETFLIX",
      externalId: "nflx-keep",
    });

    // Move the series to the 20th: every generated row is now off the grid.
    const result = await updateSeries(
      pb,
      t,
      { startDate: monthsAgo(4, 20), amount: 15.99 },
      { trackerId, userId },
    );
    const after = await rowsOf(result.template);
    const bank = after.find((r) => r.id === target.id);
    expect(bank).toBeDefined();
    // A bank row's figures are the bank's, not the template's.
    expect(bank!.amount).toBe(12.99);
    expect(after.filter((r) => r.generated).every((r) => parts(r.date).day === 20)).toBe(true);
  });

  it("deleting a whole series keeps its bank rows as standalone rows", async () => {
    const t = await series();
    await materialize(pb, trackerId, userId);
    const [first] = await rowsOf(t);
    await mergeBooking(pb, trackerId, first!, { externalId: "nflx-del", amount: 12.99 });
    await deleteSeries(pb, first!.id, t, first!.date, "all", trackerId);

    const kept = await transactionsRepo.getById(pb, first!.id);
    expect(kept).not.toBeNull();
    expect(kept!.recurringId).toBeNull();
    expect(await transactionsRepo.count(pb, { trackerId })).toBe(1);
  });

  it("totals leave out rows dated after today", async () => {
    await bankRow(TODAY, "REWE", 10);
    // A projection an older version generated months ahead.
    await transactionsRepo.create(pb, {
      trackerId,
      userId,
      type: "expense",
      description: "Miete Wohnung Dauerauftrag",
      amount: 850,
      category: "housing",
      date: shiftDays(TODAY, 20),
    });
    const summary = await summarize(pb, { trackerId, userId });
    expect(summary.totalExpenses).toBe(10);
    const ranged = await summarize(pb, {
      trackerId,
      userId,
      startDate: shiftDays(TODAY, -5),
      endDate: shiftDays(TODAY, 40),
    });
    expect(ranged.totalExpenses).toBe(10);
  });

  it("upcoming lists future occurrences and skips one already paid early", async () => {
    const due = shiftDays(TODAY, 3);
    const t = await series({
      description: "Miete Wohnung Dauerauftrag",
      amount: 850,
      category: "housing",
      startDate: due,
    });
    const before = await upcoming(pb, trackerId, 40);
    expect(before.map((u) => u.date)).toContain(due);
    expect(before[0]).toMatchObject({ seriesId: t.id, amount: 850, daysUntil: 3 });

    // Paid today, three days early: the occurrence is accounted for.
    await bankRow(TODAY, "Hausverwaltung Gruber Miete", 850, { recurringId: t.id });
    const after = await upcoming(pb, trackerId, 40);
    expect(after.map((u) => u.date)).not.toContain(due);
  });

  it("an early booking without a series is linked when its occurrence comes due", async () => {
    const t = await series({ startDate: shiftDays(TODAY, -1) });
    const early = await bankRow(shiftDays(TODAY, -3), "NETFLIX.COM");
    await materialize(pb, trackerId, userId);
    const rows = await rowsOf(t);
    expect(rows.map((r) => r.id)).toEqual([early.id]);
    // The series category replaces the automatic guess.
    expect(rows[0]!.category).toBe("entertainment");
  });

  it("suggests, accepts and dismisses a detected subscription", async () => {
    for (let back = 6; back >= 1; back--) {
      await bankRow(
        monthsAgo(back, back % 2 ? DAY - 1 : DAY),
        "SEPA-Lastschrift Spotify AB Rg 4711",
        10.99,
      );
    }
    for (const back of [3, 2, 1]) {
      await bankRow(monthsAgo(back, DAY), "SEPA-Lastschrift Vodafone GmbH Kd-Nr 1234", 39.99);
    }
    const found = await listSuggestions(pb, trackerId);
    const spotify = found.find((s) => s.merchantKey === "spotify")!;
    expect(spotify).toMatchObject({ cadence: "monthly", amount: 10.99, occurrences: 6 });

    const accepted = await acceptSuggestion(pb, ctx(), spotify.id, { category: "entertainment" });
    expect(accepted!.attached).toBe(6);
    expect((await listSuggestions(pb, trackerId)).some((s) => s.merchantKey === "spotify")).toBe(
      false,
    );

    await materialize(pb, trackerId, userId);
    const generated = (await rowsOf(accepted!.template)).filter((r) => r.generated);
    expect(generated.every((r) => r.date > monthsAgo(1, DAY))).toBe(true);

    const vodafone = found.find((s) => s.merchantKey === "vodafone")!;
    expect(vodafone).toBeDefined();
    await dismissSuggestion(pb, ctx(), vodafone);
    expect((await listSuggestions(pb, trackerId)).some((s) => s.merchantKey === "vodafone")).toBe(
      false,
    );
  });
});
