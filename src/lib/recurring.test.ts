import { describe, expect, test } from "vitest";

import { computeOccurrences } from "./recurring";

describe("computeOccurrences", () => {
  test("generates daily occurrences inside the range", () => {
    expect(computeOccurrences("2026-01-01", "2026-01-05", "daily", "2026-01-01", null, [])).toEqual(
      ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-05"],
    );
  });

  test("generates weekly occurrences", () => {
    expect(
      computeOccurrences("2026-01-01", "2026-01-31", "weekly", "2026-01-05", null, []),
    ).toEqual(["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26"]);
  });

  test("clamps month-end overflow (Jan 31 + 1 month is the last day of February)", () => {
    const result = computeOccurrences(
      "2026-01-01",
      "2026-04-30",
      "monthly",
      "2026-01-31",
      null,
      [],
    );
    expect(result).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
  });

  test("clamps Feb 29 to Feb 28 in a non-leap year", () => {
    // 2024 was a leap year; 2025 is not.
    const result = computeOccurrences("2024-01-01", "2025-12-31", "yearly", "2024-02-29", null, []);
    expect(result).toEqual(["2024-02-29", "2025-02-28"]);
  });

  test("skips excluded dates", () => {
    const result = computeOccurrences("2026-01-01", "2026-01-04", "daily", "2026-01-01", null, [
      "2026-01-02",
      "2026-01-03",
    ]);
    expect(result).toEqual(["2026-01-01", "2026-01-04"]);
  });

  test("stops at the template end date", () => {
    const result = computeOccurrences(
      "2026-01-01",
      "2026-12-31",
      "monthly",
      "2026-01-15",
      "2026-03-31",
      [],
    );
    expect(result).toEqual(["2026-01-15", "2026-02-15", "2026-03-15"]);
  });

  test("omits occurrences before the range start", () => {
    const result = computeOccurrences(
      "2026-06-01",
      "2026-08-31",
      "monthly",
      "2026-01-10",
      null,
      [],
    );
    expect(result).toEqual(["2026-06-10", "2026-07-10", "2026-08-10"]);
  });

  test("returns nothing when the template starts after the range", () => {
    expect(computeOccurrences("2026-01-01", "2026-01-31", "daily", "2026-05-01", null, [])).toEqual(
      [],
    );
  });

  test("returns nothing when the template ended before the range", () => {
    expect(
      computeOccurrences("2026-06-01", "2026-06-30", "monthly", "2026-01-01", "2026-03-01", []),
    ).toEqual([]);
  });

  test("returns nothing for an inverted range", () => {
    // Pruning judges a series over [startDate, latest existing row]; a series
    // whose start moved past all of its rows inverts that range and must yield
    // no valid dates rather than looping.
    expect(computeOccurrences("2026-06-30", "2026-06-01", "daily", "2026-06-30", null, [])).toEqual(
      [],
    );
  });

  test("materializes the months a start date moved earlier now covers", () => {
    // The reported bug: "start a month earlier" has to produce that month's row.
    expect(
      computeOccurrences("2026-01-01", "2026-05-31", "monthly", "2026-02-15", null, []),
    ).toEqual(["2026-02-15", "2026-03-15", "2026-04-15", "2026-05-15"]);
  });

  test("a range starting before the template start still begins at the template", () => {
    expect(
      computeOccurrences("2025-01-01", "2026-03-31", "yearly", "2026-02-01", null, []),
    ).toEqual(["2026-02-01"]);
  });
});
