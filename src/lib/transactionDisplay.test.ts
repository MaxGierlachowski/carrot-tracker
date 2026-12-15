import { describe, expect, it } from "vitest";

import {
  formatDayHeading,
  formatDue,
  frequencyLabel,
  groupBy,
  netTotal,
} from "./transactionDisplay";

describe("formatDayHeading", () => {
  const today = new Date(2026, 11, 14);
  it("names today and yesterday", () => {
    expect(formatDayHeading("2026-12-14", today)).toBe("Today, 14 Dec");
    expect(formatDayHeading("2026-12-13", today)).toBe("Yesterday, 13 Dec");
  });
  it("uses the weekday otherwise, and the year when it differs", () => {
    expect(formatDayHeading("2026-12-11", today)).toBe("Friday, 11 Dec");
    expect(formatDayHeading("2025-11-03", today)).toBe("Monday, 3 Nov 2025");
  });
});

describe("formatDue", () => {
  it("says today and tomorrow, then the date", () => {
    expect(formatDue("2026-12-15", 0)).toBe("Today");
    expect(formatDue("2026-12-16", 1)).toBe("Tomorrow");
    expect(formatDue("2026-12-18", 3)).toBe("18 Dec");
  });
});

describe("frequencyLabel", () => {
  it("spells out intervals above one", () => {
    expect(frequencyLabel("monthly")).toBe("monthly");
    expect(frequencyLabel("weekly", 2)).toBe("every 2 weeks");
    expect(frequencyLabel("monthly", 3)).toBe("every 3 months");
  });
});

describe("groupBy", () => {
  it("groups consecutive rows by key", () => {
    const groups = groupBy(["a1", "a2", "b1", "a3"], (s) => s[0]!);
    expect(groups.map((g) => [g.key, g.rows.length])).toEqual([
      ["a", 2],
      ["b", 1],
      ["a", 1],
    ]);
  });
});

describe("netTotal", () => {
  it("subtracts spending from income and ignores transfers", () => {
    expect(
      netTotal([
        { type: "income", amount: 100 },
        { type: "expense", amount: 30 },
        { type: "transfer", amount: 600 },
      ]),
    ).toBe(70);
  });
  it("is null when only transfers count", () => {
    expect(netTotal([{ type: "transfer", amount: 600 }])).toBeNull();
  });
});
