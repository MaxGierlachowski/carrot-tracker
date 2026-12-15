import { describe, expect, it } from "vitest";

import { type Schedule, schedule as makeSchedule } from "@/lib/recurring/schedule";
import type { Transaction } from "@/shared/types";

import { defaultWindow, isRegenerable, offScheduleDates } from "./recurring";

/**
 * The dashboard's default view carries no date filter. Materialization used to
 * be skipped entirely in that case, so a series the user had just created
 * produced no rows until they happened to pick a range.
 */
describe("defaultWindow", () => {
  it("starts twelve months back, so an old series cannot create years of rows", () => {
    expect(defaultWindow(new Date("2026-09-13T10:00:00Z")).start).toBe("2025-09-01");
  });

  it("ends three whole months ahead, the same for every series", () => {
    expect(defaultWindow(new Date("2026-09-13T10:00:00Z")).end).toBe("2026-12-31");
  });

  it("ends on the real last day of that month", () => {
    // November has 30 days; the horizon must not spill into December.
    expect(defaultWindow(new Date("2026-08-05T00:00:00Z")).end).toBe("2026-11-30");
  });

  it("covers February in a leap year", () => {
    expect(defaultWindow(new Date("2027-11-05T00:00:00Z")).end).toBe("2028-02-29");
  });

  it("crosses the year boundary at both ends", () => {
    const { start, end } = defaultWindow(new Date("2026-01-20T00:00:00Z"));
    expect(start).toBe("2025-01-01");
    expect(end).toBe("2026-04-30");
  });

  it("does not depend on the day of the month", () => {
    const first = defaultWindow(new Date("2026-09-01T00:00:00Z"));
    const last = defaultWindow(new Date("2026-09-30T23:00:00Z"));
    expect(first).toEqual(last);
  });
});

const schedule = (over: Partial<Schedule> = {}): Schedule =>
  makeSchedule({ frequency: "monthly", startDate: "2026-03-15", ...over });

/**
 * Editing a series used to write the template and leave the rows it had already
 * produced untouched, so a re-timed series kept occurrences its new schedule
 * does not produce. This decides which of those have to go.
 */
describe("offScheduleDates", () => {
  it("keeps every date that still lands on the schedule", () => {
    const existing = ["2026-03-15", "2026-04-15", "2026-05-15"];
    expect(offScheduleDates(schedule(), existing)).toEqual([]);
  });

  it("drops occurrences before a start date that moved later", () => {
    const existing = ["2026-03-15", "2026-04-15", "2026-05-15"];
    expect(offScheduleDates(schedule({ startDate: "2026-04-15" }), existing)).toEqual([
      "2026-03-15",
    ]);
  });

  it("keeps occurrences created for a start date that moved earlier", () => {
    // Moving the start back adds dates; it never invalidates the existing ones.
    const existing = ["2026-03-15", "2026-04-15"];
    expect(offScheduleDates(schedule({ startDate: "2026-02-15" }), existing)).toEqual([]);
  });

  it("drops occurrences past a newly set end date", () => {
    const existing = ["2026-03-15", "2026-04-15", "2026-05-15"];
    expect(offScheduleDates(schedule({ endDate: "2026-04-30" }), existing)).toEqual(["2026-05-15"]);
  });

  it("drops the occurrences a changed frequency no longer produces", () => {
    const existing = ["2026-03-15", "2026-04-15", "2026-05-15", "2026-06-15"];
    // Yearly from the same start keeps only the first of them.
    expect(offScheduleDates(schedule({ frequency: "yearly" }), existing)).toEqual([
      "2026-04-15",
      "2026-05-15",
      "2026-06-15",
    ]);
  });

  it("keeps rows beyond the materialization horizon that are still on the grid", () => {
    // Older series carry rows far into the future from a wider horizon. An
    // unrelated edit must not delete them.
    const existing = ["2026-03-15", "2027-01-15", "2027-06-15"];
    expect(offScheduleDates(schedule(), existing)).toEqual([]);
  });

  it("drops a row on a date the user has excluded", () => {
    const existing = ["2026-03-15", "2026-04-15"];
    expect(offScheduleDates(schedule({ excludedDates: ["2026-04-15"] }), existing)).toEqual([
      "2026-04-15",
    ]);
  });

  it("drops everything when the whole series now ends before its first row", () => {
    const existing = ["2026-03-15", "2026-04-15"];
    expect(offScheduleDates(schedule({ startDate: "2027-01-01" }), existing)).toEqual(existing);
  });

  it("has nothing to do for a series with no occurrences yet", () => {
    expect(offScheduleDates(schedule(), [])).toEqual([]);
  });

  it("follows month-end clamping, so Jan 31 monthly keeps Feb 28", () => {
    const existing = ["2026-01-31", "2026-02-28", "2026-03-31"];
    expect(offScheduleDates(schedule({ startDate: "2026-01-31" }), existing)).toEqual([]);
  });
});

describe("isRegenerable", () => {
  const TODAY = "2026-12-15";
  const row = (over: Partial<Transaction>): Transaction => ({
    id: "row000000000001",
    type: "expense",
    description: "Netflix",
    amount: 12.99,
    category: "entertainment",
    categorySource: "manual",
    date: "2026-11-14",
    reconciled: false,
    accountId: null,
    accountName: null,
    recurringId: "ser000000000001",
    merchant: null,
    created: "",
    updated: "",
    synced: false,
    generated: false,
    ...over,
  });

  it("a generated, unconfirmed row may be regenerated", () => {
    expect(isRegenerable(row({ generated: true }), TODAY)).toBe(true);
  });

  it("a bank row never is, even off the schedule", () => {
    expect(isRegenerable(row({ synced: true, generated: true }), TODAY)).toBe(false);
  });

  it("an imported (reconciled) row never is", () => {
    expect(isRegenerable(row({ reconciled: true, date: "2027-01-14" }), TODAY)).toBe(false);
  });

  it("a past row from before the generated flag existed is kept", () => {
    expect(isRegenerable(row({}), TODAY)).toBe(false);
  });

  it("a legacy projection dated in the future may be regenerated", () => {
    expect(isRegenerable(row({ date: "2027-02-14" }), TODAY)).toBe(true);
  });
});
