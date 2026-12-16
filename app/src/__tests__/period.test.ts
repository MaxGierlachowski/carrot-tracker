import { periodFilters, periodLabel } from "~/lib/period";

const today = new Date(2026, 11, 16);

describe("periodFilters", () => {
  it("covers the whole current month", () => {
    expect(periodFilters("month", today)).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      accountId: null,
    });
  });

  it("steps back across a year boundary", () => {
    const january = new Date(2027, 0, 10);
    expect(periodFilters("last-month", january)).toMatchObject({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });
  });

  it("leaves the range out for all time", () => {
    expect(periodFilters("all", today)).toEqual({ accountId: null });
  });
});

describe("periodLabel", () => {
  it("uses the web's range labels", () => {
    expect(periodLabel(periodFilters("month", today))).toBe("December 2026");
    expect(periodLabel(periodFilters("year", today))).toBe("2026");
    expect(periodLabel(periodFilters("all", today))).toBe("All time");
  });
});
