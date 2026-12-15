import { describe, expect, test } from "vitest";

import { keepsOwnDescription } from "./matching";

const row = (over: Partial<Parameters<typeof keepsOwnDescription>[0]> = {}) => ({
  categorySource: "manual" as const,
  description: "Netflix",
  recurringId: "abcdefghijklmno",
  ...over,
});

describe("keepsOwnDescription", () => {
  test("a series row still carrying the generated text takes the statement text", () => {
    expect(keepsOwnDescription(row(), "Netflix")).toBe(false);
  });

  test("a series row the user renamed keeps its own text", () => {
    expect(keepsOwnDescription(row({ description: "Netflix (family plan)" }), "Netflix")).toBe(
      true,
    );
  });

  test("a hand-entered row with no series keeps its own text", () => {
    expect(keepsOwnDescription(row({ recurringId: null, description: "Coffee" }), null)).toBe(true);
  });

  test("an automatically categorized row takes the statement text", () => {
    for (const categorySource of ["ai", "keyword", "merchant"] as const) {
      expect(
        keepsOwnDescription(row({ categorySource, description: "Something else" }), "Netflix"),
      ).toBe(false);
    }
  });
});
