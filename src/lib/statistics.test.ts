import { describe, expect, it } from "vitest";

import {
  bucketKeys,
  bucketLabel,
  bucketRange,
  periodLength,
  stackExpenses,
} from "@/lib/statistics";
import type { Statistics } from "@/shared/types";

describe("statistics", () => {
  it("lists every bucket of the period", () => {
    expect(bucketKeys("2026-07-01", "2026-12-31", "months")).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
    expect(bucketKeys("2026-12-30", "2027-01-01", "days")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
    ]);
  });

  it("fills empty buckets with zero", () => {
    const stats: Statistics = {
      static: { expenses: [{ date: "2026-08", amount: 900 }], income: [] },
      dynamic: { expenses: [{ date: "2026-07", amount: 120.5 }], income: [] },
      granularity: "months",
    };
    expect(stackExpenses(stats, ["2026-07", "2026-08"])).toEqual([
      { key: "2026-07", fixed: 0, flexible: 120.5 },
      { key: "2026-08", fixed: 900, flexible: 0 },
    ]);
  });

  it("knows a bucket's dates and label", () => {
    expect(bucketRange("2026-02", "months")).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(bucketRange("2026-02-03", "days")).toEqual({ start: "2026-02-03", end: "2026-02-03" });
    expect(bucketLabel("2026-07", "months", false)).toBe("Jul");
    expect(bucketLabel("2026-07", "months", true)).toBe("Jul 26");
  });

  it("names the length of the period", () => {
    expect(periodLength("2026-07-01", "2026-12-31")).toBe("6 months");
    expect(periodLength("2026-12-01", "2026-12-15")).toBe("15 days");
  });
});
