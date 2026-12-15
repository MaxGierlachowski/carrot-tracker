import { describe, expect, it } from "vitest";

import { parseAmountInput, toAmountInput } from "./amountInput";

describe("parseAmountInput", () => {
  it("reads German and plain decimals", () => {
    expect(parseAmountInput("42,90")).toBe(42.9);
    expect(parseAmountInput("1.234,50 €")).toBe(1234.5);
    expect(parseAmountInput("42.90")).toBe(42.9);
    expect(parseAmountInput("15")).toBe(15);
  });
  it("rejects anything else", () => {
    expect(parseAmountInput("")).toBeNaN();
    expect(parseAmountInput("abc")).toBeNaN();
    expect(parseAmountInput("-5")).toBeNaN();
  });
});

describe("toAmountInput", () => {
  it("writes a decimal comma", () => {
    expect(toAmountInput(42.9)).toBe("42,90");
  });
});
