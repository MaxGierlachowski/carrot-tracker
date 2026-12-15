import { describe, expect, test } from "vitest";

import {
  computeOccurrences,
  nextOccurrence,
  schedule,
  toleranceDays,
  uncoveredOccurrences,
} from "./schedule";

describe("computeOccurrences", () => {
  test("generates daily occurrences inside the range", () => {
    expect(
      computeOccurrences(
        schedule({ frequency: "daily", startDate: "2026-01-01", endDate: null, excludedDates: [] }),
        "2026-01-01",
        "2026-01-05",
      ),
    ).toEqual(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"]);
  });

  test("generates weekly occurrences", () => {
    expect(
      computeOccurrences(
        schedule({
          frequency: "weekly",
          startDate: "2026-01-05",
          endDate: null,
          excludedDates: [],
        }),
        "2026-01-01",
        "2026-01-31",
      ),
    ).toEqual(["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26"]);
  });

  test("clamps month-end overflow (Jan 31 + 1 month is the last day of February)", () => {
    const result = computeOccurrences(
      schedule({ frequency: "monthly", startDate: "2026-01-31", endDate: null, excludedDates: [] }),
      "2026-01-01",
      "2026-04-30",
    );
    expect(result).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  test("clamps Feb 29 to Feb 28 in a non-leap year", () => {
    // 2024 was a leap year; 2025 is not.
    const result = computeOccurrences(
      schedule({ frequency: "yearly", startDate: "2024-02-29", endDate: null, excludedDates: [] }),
      "2024-01-01",
      "2025-12-31",
    );
    expect(result).toEqual(["2024-02-29", "2025-02-28"]);
  });

  test("skips excluded dates", () => {
    const result = computeOccurrences(
      schedule({
        frequency: "daily",
        startDate: "2026-01-01",
        endDate: null,
        excludedDates: ["2026-01-02", "2026-01-03"],
      }),
      "2026-01-01",
      "2026-01-04",
    );
    expect(result).toEqual(["2026-01-01", "2026-01-04"]);
  });

  test("stops at the template end date", () => {
    const result = computeOccurrences(
      schedule({
        frequency: "monthly",
        startDate: "2026-01-15",
        endDate: "2026-03-31",
        excludedDates: [],
      }),
      "2026-01-01",
      "2026-12-31",
    );
    expect(result).toEqual(["2026-01-15", "2026-02-15", "2026-03-15"]);
  });

  test("omits occurrences before the range start", () => {
    const result = computeOccurrences(
      schedule({ frequency: "monthly", startDate: "2026-01-10", endDate: null, excludedDates: [] }),
      "2026-06-01",
      "2026-08-31",
    );
    expect(result).toEqual(["2026-06-10", "2026-07-10", "2026-08-10"]);
  });

  test("returns nothing when the template starts after the range", () => {
    expect(
      computeOccurrences(
        schedule({ frequency: "daily", startDate: "2026-05-01", endDate: null, excludedDates: [] }),
        "2026-01-01",
        "2026-01-31",
      ),
    ).toEqual([]);
  });

  test("returns nothing when the template ended before the range", () => {
    expect(
      computeOccurrences(
        schedule({
          frequency: "monthly",
          startDate: "2026-01-01",
          endDate: "2026-03-01",
          excludedDates: [],
        }),
        "2026-06-01",
        "2026-06-30",
      ),
    ).toEqual([]);
  });

  test("returns nothing for an inverted range", () => {
    // Pruning judges a series over [startDate, latest existing row]; a series
    // whose start moved past all of its rows inverts that range and must yield
    // no valid dates rather than looping.
    expect(
      computeOccurrences(
        schedule({ frequency: "daily", startDate: "2026-06-30", endDate: null, excludedDates: [] }),
        "2026-06-30",
        "2026-06-01",
      ),
    ).toEqual([]);
  });

  test("materializes the months a start date moved earlier now covers", () => {
    // The reported bug: "start a month earlier" has to produce that month's row.
    expect(
      computeOccurrences(
        schedule({
          frequency: "monthly",
          startDate: "2026-02-15",
          endDate: null,
          excludedDates: [],
        }),
        "2026-01-01",
        "2026-05-31",
      ),
    ).toEqual(["2026-02-15", "2026-03-15", "2026-04-15", "2026-05-15"]);
  });

  test("a range starting before the template start still begins at the template", () => {
    expect(
      computeOccurrences(
        schedule({
          frequency: "yearly",
          startDate: "2026-02-01",
          endDate: null,
          excludedDates: [],
        }),
        "2025-01-01",
        "2026-03-31",
      ),
    ).toEqual(["2026-02-01"]);
  });
});

describe("computeOccurrences with intervals and anchors", () => {
  test("every two weeks (biweekly salary)", () => {
    const s = schedule({ frequency: "weekly", interval: 2, startDate: "2026-01-02" });
    expect(computeOccurrences(s, "2026-01-01", "2026-02-28")).toEqual([
      "2026-01-02",
      "2026-01-16",
      "2026-01-30",
      "2026-02-13",
      "2026-02-27",
    ]);
  });

  test("quarterly insurance keeps its day", () => {
    const s = schedule({ frequency: "monthly", interval: 3, startDate: "2026-01-15" });
    expect(computeOccurrences(s, "2026-01-01", "2026-12-31")).toEqual([
      "2026-01-15",
      "2026-04-15",
      "2026-07-15",
      "2026-10-15",
    ]);
  });

  test("half-yearly", () => {
    const s = schedule({ frequency: "monthly", interval: 6, startDate: "2025-03-31" });
    expect(computeOccurrences(s, "2025-01-01", "2026-12-31")).toEqual([
      "2025-03-31",
      "2025-09-30",
      "2026-03-31",
      "2026-09-30",
    ]);
  });

  test("monthly on the 31st lands on each month's last day and returns to the 31st", () => {
    const s = schedule({ frequency: "monthly", startDate: "2026-01-31" });
    expect(computeOccurrences(s, "2026-01-01", "2026-05-31")).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
  });

  test("an explicit anchor day wins over a start date on a short month", () => {
    const s = schedule({ frequency: "monthly", startDate: "2026-02-28", anchorDay: 31 });
    expect(computeOccurrences(s, "2026-02-01", "2026-04-30")).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  test("an anchor before the start day skips the start month", () => {
    const s = schedule({ frequency: "monthly", startDate: "2026-01-20", anchorDay: 5 });
    expect(computeOccurrences(s, "2026-01-01", "2026-03-31")).toEqual(["2026-02-05", "2026-03-05"]);
  });

  test("weekend roll: following moves Saturday and Sunday to Monday", () => {
    // 2026-02-01 is a Sunday, 2026-08-01 a Saturday.
    const s = schedule({ frequency: "monthly", startDate: "2026-01-01", weekendRoll: "following" });
    const dates = computeOccurrences(s, "2026-01-01", "2026-08-31");
    expect(dates).toContain("2026-02-02");
    expect(dates).toContain("2026-08-03");
    expect(dates).not.toContain("2026-02-01");
  });

  test("weekend roll: preceding moves to Friday, even across a month boundary", () => {
    const s = schedule({ frequency: "monthly", startDate: "2026-01-01", weekendRoll: "preceding" });
    const dates = computeOccurrences(s, "2026-01-01", "2026-08-31");
    expect(dates).toContain("2026-01-30");
    expect(dates).toContain("2026-07-31");
  });

  test("skips far ahead without losing an occurrence", () => {
    const s = schedule({ frequency: "daily", startDate: "2020-01-01" });
    expect(computeOccurrences(s, "2026-03-01", "2026-03-03")).toEqual([
      "2026-03-01",
      "2026-03-02",
      "2026-03-03",
    ]);
  });
});

describe("toleranceDays", () => {
  test("defaults to five days for monthly", () => {
    expect(toleranceDays({ frequency: "monthly", interval: 1 })).toBe(5);
  });
  test("never reaches half a period", () => {
    expect(toleranceDays({ frequency: "weekly", interval: 1 })).toBe(3);
    expect(toleranceDays({ frequency: "daily", interval: 1 })).toBe(0);
    expect(toleranceDays({ frequency: "weekly", interval: 2 }, 10)).toBe(6);
  });
});

describe("uncoveredOccurrences", () => {
  test("off-grid real rows (15th, 16th) cover the 14th", () => {
    const occ = ["2026-01-14", "2026-02-14", "2026-03-14", "2026-04-14"];
    const rows = ["2026-01-15", "2026-02-16", "2026-03-14"];
    expect(uncoveredOccurrences(occ, rows, 5)).toEqual(["2026-04-14"]);
  });

  test("rent due on the 1st paid on the 30th, 31st or 2nd is covered", () => {
    const occ = ["2026-01-01", "2026-02-01", "2026-03-01"];
    const rows = ["2025-12-30", "2026-01-31", "2026-03-02"];
    expect(uncoveredOccurrences(occ, rows, 5)).toEqual([]);
  });

  test("one row never covers two occurrences", () => {
    const occ = ["2026-01-01", "2026-01-08"];
    expect(uncoveredOccurrences(occ, ["2026-01-04"], 3)).toEqual(["2026-01-08"]);
  });
});

describe("nextOccurrence", () => {
  test("the first date strictly after", () => {
    const s = schedule({ frequency: "monthly", startDate: "2026-01-14" });
    expect(nextOccurrence(s, "2026-03-14")).toBe("2026-04-14");
  });
});
