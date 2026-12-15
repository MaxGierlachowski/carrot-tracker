import { describe, expect, test } from "vitest";

import { daysBetween, isIsoDate, isoFromParts, shiftDays } from "./dates";
import { levenshtein, normalizeText, similarity } from "./strings";

describe("levenshtein", () => {
  test.each([
    ["", "", 0],
    ["abc", "", 3],
    ["", "abc", 3],
    ["kitten", "sitting", 3],
    ["flaw", "lawn", 2],
    ["same", "same", 0],
  ])("%s -> %s = %i", (a, b, d) => {
    expect(levenshtein(a, b)).toBe(d);
    expect(levenshtein(b, a)).toBe(d);
  });
});

describe("similarity", () => {
  test("is 1 for equal strings and scales with distance", () => {
    expect(similarity("netflix", "netflix")).toBe(1);
    expect(similarity("abcd", "abcx")).toBeCloseTo(0.75);
    expect(similarity("abc", "xyz")).toBe(0);
  });

  test("lets the caller decide what two empty strings are", () => {
    expect(similarity("", "")).toBe(1);
    expect(similarity("", "", 0)).toBe(0);
  });
});

describe("normalizeText", () => {
  test("folds case, accents and punctuation", () => {
    expect(normalizeText("  BILLA  Dankt-Ihnen! ")).toBe("billa dankt ihnen");
    expect(normalizeText("Café Größe")).toBe("cafe große");
  });
});

describe("dates", () => {
  test("shiftDays crosses month, year and leap day", () => {
    expect(shiftDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(shiftDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftDays("2026-03-29", 0)).toBe("2026-03-29");
  });

  test("daysBetween is signed", () => {
    expect(daysBetween("2026-03-01", "2026-03-08")).toBe(7);
    expect(daysBetween("2026-03-08", "2026-03-01")).toBe(-7);
    // Across the European DST change.
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
  });

  test("isIsoDate rejects impossible dates", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("26-02-01")).toBe(false);
    expect(isoFromParts(2024, 2, 29)).toBe("2024-02-29");
    expect(isoFromParts(2025, 2, 29)).toBeNull();
  });
});
