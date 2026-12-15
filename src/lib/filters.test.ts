import { describe, expect, it } from "vitest";

import {
  formatRangeLabel,
  readFilters,
  resolveAccountSelection,
  shiftDateRange,
  withoutTrackerFilters,
} from "@/lib/filters";
import { toDateString } from "@/lib/format";
import type { Account } from "@/shared/types";

const accounts: Account[] = [
  { id: "aaaaaaaaaaaaaaa", name: "Karottenbank", iban: null },
  { id: "bbbbbbbbbbbbbbb", name: "Main Account", iban: null },
];

describe("resolveAccountSelection", () => {
  it("keeps the account named in the URL", () => {
    const active = resolveAccountSelection(accounts, {
      accountId: "bbbbbbbbbbbbbbb",
      isExplicitAll: false,
    });
    expect(active?.id).toBe("bbbbbbbbbbbbbbb");
  });

  it("falls back to the first account on a first visit", () => {
    const active = resolveAccountSelection(accounts, { accountId: null, isExplicitAll: false });
    expect(active?.id).toBe("aaaaaaaaaaaaaaa");
  });

  it("keeps an explicit All Accounts instead of force-selecting the first", () => {
    const active = resolveAccountSelection(accounts, { accountId: null, isExplicitAll: true });
    expect(active).toBeNull();
  });

  it("falls back when the remembered account no longer exists", () => {
    const active = resolveAccountSelection(accounts, {
      accountId: "ccccccccccccccc",
      isExplicitAll: false,
    });
    expect(active?.id).toBe("aaaaaaaaaaaaaaa");
  });

  it("returns nothing when the tracker has no accounts", () => {
    expect(resolveAccountSelection([], { accountId: null, isExplicitAll: false })).toBeNull();
  });
});

describe("withoutTrackerFilters", () => {
  it("drops the account and date filters of the tracker being left", () => {
    const next = withoutTrackerFilters(
      "https://example.test/dashboard/tracker?account_id=aaaaaaaaaaaaaaa&account_scope=all&start_date=2026-01-01&end_date=2026-01-31&tab=members",
    );
    expect(next).toBe("https://example.test/dashboard/tracker?tab=members");
  });

  it("leaves a URL that carries no filters alone", () => {
    expect(withoutTrackerFilters("https://example.test/dashboard/statistics")).toBe(
      "https://example.test/dashboard/statistics",
    );
  });
});

describe("readFilters", () => {
  it("reads the range and account from the query string", () => {
    expect(
      readFilters("?start_date=2026-12-01&end_date=2026-12-31&account_id=aaaaaaaaaaaaaaa"),
    ).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      accountId: "aaaaaaaaaaaaaaa",
      isExplicitAll: false,
    });
  });

  it("ignores half a range", () => {
    expect(readFilters("?start_date=2026-12-01&account_scope=all")).toEqual({
      startDate: undefined,
      endDate: undefined,
      accountId: null,
      isExplicitAll: true,
    });
  });
});

const range = (from: string, to: string) => ({
  from: new Date(`${from}T00:00:00`),
  to: new Date(`${to}T00:00:00`),
});
const asStrings = (r: { from: Date; to: Date }) => [toDateString(r.from), toDateString(r.to)];

describe("shiftDateRange", () => {
  it("steps a month to the whole next month", () => {
    expect(asStrings(shiftDateRange(range("2026-01-01", "2026-01-31"), 1))).toEqual([
      "2026-02-01",
      "2026-02-28",
    ]);
  });

  it("steps a quarter by three months", () => {
    expect(asStrings(shiftDateRange(range("2026-07-01", "2026-09-30"), -1))).toEqual([
      "2026-04-01",
      "2026-06-30",
    ]);
  });

  it("steps a custom range by its length in days", () => {
    expect(asStrings(shiftDateRange(range("2026-12-01", "2026-12-15"), 1))).toEqual([
      "2026-12-16",
      "2026-12-30",
    ]);
  });
});

describe("formatRangeLabel", () => {
  it("names a month, a span of months and a year", () => {
    expect(formatRangeLabel(range("2026-12-01", "2026-12-31"))).toBe("December 2026");
    expect(formatRangeLabel(range("2026-12-01", "2026-12-31"), { short: true })).toBe("Dec 2026");
    expect(formatRangeLabel(range("2026-07-01", "2026-12-31"))).toBe("Jul to Dec 2026");
    expect(formatRangeLabel(range("2026-07-01", "2026-12-31"), { short: true })).toBe("Jul–Dec");
    expect(formatRangeLabel(range("2026-01-01", "2026-12-31"))).toBe("2026");
  });

  it("names a custom range and all time", () => {
    expect(formatRangeLabel(range("2026-12-01", "2026-12-15"))).toBe("1 to 15 Dec 2026");
    expect(formatRangeLabel(undefined)).toBe("All time");
  });
});
