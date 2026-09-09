import { describe, expect, test } from "vitest";

import { suggestCategory } from "./transaction-matcher";

describe("suggestCategory", () => {
  test("matches expense keywords case-insensitively", () => {
    expect(suggestCategory("STARBUCKS STORE 123", false)).toBe("food");
    expect(suggestCategory("Uber trip Tuesday", false)).toBe("transport");
    expect(suggestCategory("AMAZON MARKETPLACE", false)).toBe("shopping");
    expect(suggestCategory("Netflix monthly", false)).toBe("entertainment");
    expect(suggestCategory("CVS PHARMACY", false)).toBe("health");
  });

  test("matches income keywords only in income mode", () => {
    expect(suggestCategory("ACME PAYROLL", true)).toBe("salary");
    expect(suggestCategory("Dividend payout", true)).toBe("investment");
    expect(suggestCategory("Refund for order", true)).toBe("refund");
  });

  test("uses a different keyword table per direction", () => {
    // "payroll" is an income keyword and must not match as an expense.
    expect(suggestCategory("ACME PAYROLL", false)).toBeUndefined();
  });

  test("returns undefined when nothing matches", () => {
    expect(suggestCategory("ZZZ unknown counterparty", false)).toBeUndefined();
    expect(suggestCategory("", false)).toBeUndefined();
  });
});
