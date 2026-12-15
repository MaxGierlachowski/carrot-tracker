import { describe, expect, it } from "vitest";

import {
  isSeriesActive,
  monthlyEquivalent,
  nextDue,
  ordinal,
  parseRepeatKey,
  repeatKey,
  repeatLabel,
  scheduleLabel,
} from "@/lib/recurring/summary";

const base = {
  frequency: "monthly" as const,
  interval: 1,
  startDate: "2026-01-13",
  endDate: null,
  excludedDates: [],
  anchorDay: null,
  weekendRoll: "none" as const,
};

describe("recurring summary", () => {
  it("knows whether a series still runs", () => {
    expect(isSeriesActive({ endDate: null }, "2026-12-15")).toBe(true);
    expect(isSeriesActive({ endDate: "2026-12-15" }, "2026-12-15")).toBe(true);
    expect(isSeriesActive({ endDate: "2026-12-14" }, "2026-12-15")).toBe(false);
  });

  it("converts every frequency to a monthly amount", () => {
    expect(monthlyEquivalent({ amount: 960, frequency: "monthly", interval: 1 })).toBe(960);
    expect(monthlyEquivalent({ amount: 300, frequency: "monthly", interval: 3 })).toBe(100);
    expect(monthlyEquivalent({ amount: 120, frequency: "yearly", interval: 1 })).toBe(10);
    expect(monthlyEquivalent({ amount: 7, frequency: "weekly", interval: 1 })).toBeCloseTo(
      30.44,
      2,
    );
  });

  it("finds the next due date, today included", () => {
    expect(nextDue(base, "2026-12-13")).toBe("2026-12-13");
    expect(nextDue(base, "2026-12-14")).toBe("2027-01-13");
    expect(nextDue({ ...base, endDate: "2026-11-30" }, "2026-12-14")).toBeNull();
  });

  it("writes ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 31].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "31st",
    ]);
  });

  it("describes the schedule in words", () => {
    expect(repeatLabel("monthly")).toBe("Monthly");
    expect(repeatLabel("monthly", 3)).toBe("Quarterly");
    expect(repeatLabel("weekly", 2)).toBe("Every 2 weeks");
    expect(scheduleLabel(base)).toBe("Monthly, 13th");
    expect(scheduleLabel({ ...base, anchorDay: 1 })).toBe("Monthly, 1st");
    expect(scheduleLabel({ ...base, frequency: "weekly", startDate: "2026-12-14" })).toBe(
      "Weekly, Mon",
    );
    expect(scheduleLabel({ ...base, frequency: "yearly", startDate: "2026-03-03" })).toBe(
      "Yearly, 3 Mar",
    );
  });

  it("round-trips the repeat choice", () => {
    expect(parseRepeatKey(repeatKey("monthly", 6))).toEqual({ frequency: "monthly", interval: 6 });
  });
});
