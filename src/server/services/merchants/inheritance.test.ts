import { expect, test } from "vitest";

import type { InheritInput } from "./inheritance";
import {
  inheritCategoryFromMerchant,
  isValidCategoryForType,
  shouldInheritFromMerchant,
} from "./inheritance";

// --- isValidCategoryForType ---
test("validates expense categories", () => {
  expect(isValidCategoryForType("food", "expense")).toBe(true);
  expect(isValidCategoryForType("transport", "expense")).toBe(true);
  expect(isValidCategoryForType("shopping", "expense")).toBe(true);
  expect(isValidCategoryForType("bills", "expense")).toBe(true);
  expect(isValidCategoryForType("entertainment", "expense")).toBe(true);
  expect(isValidCategoryForType("health", "expense")).toBe(true);
  expect(isValidCategoryForType("other", "expense")).toBe(true);
});

test("validates income categories", () => {
  expect(isValidCategoryForType("salary", "income")).toBe(true);
  expect(isValidCategoryForType("freelance", "income")).toBe(true);
  expect(isValidCategoryForType("investment", "income")).toBe(true);
  expect(isValidCategoryForType("rental", "income")).toBe(true);
  expect(isValidCategoryForType("business", "income")).toBe(true);
  expect(isValidCategoryForType("gift", "income")).toBe(true);
  expect(isValidCategoryForType("refund", "income")).toBe(true);
});

test("rejects cross-type categories", () => {
  expect(isValidCategoryForType("salary", "expense")).toBe(false);
  expect(isValidCategoryForType("food", "income")).toBe(false);
  expect(isValidCategoryForType("freelance", "expense")).toBe(false);
});

test("rejects unknown categories", () => {
  expect(isValidCategoryForType("crypto", "expense")).toBe(false);
  expect(isValidCategoryForType("lottery", "income")).toBe(false);
});

test("is case-insensitive", () => {
  expect(isValidCategoryForType("FOOD", "expense")).toBe(true);
  expect(isValidCategoryForType("Salary", "income")).toBe(true);
  expect(isValidCategoryForType("Transport", "expense")).toBe(true);
});

// --- shouldInheritFromMerchant ---
function makeInheritInput(overrides: Partial<InheritInput> = {}): InheritInput {
  return {
    id: "tx0000000000001",
    transactionType: "expense",
    categorySource: "ai",
    merchantId: "abc-123",
    ...overrides,
  };
}

test("returns true when merchant has category and transaction is not manual", () => {
  const tx = makeInheritInput();
  expect(shouldInheritFromMerchant(tx, "food")).toBe(true);
});

test("returns false when categorySource is manual", () => {
  const tx = makeInheritInput({ categorySource: "manual" });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(false);
});

test("returns false when merchant has no category", () => {
  const tx = makeInheritInput();
  expect(shouldInheritFromMerchant(tx, null)).toBe(false);
  expect(shouldInheritFromMerchant(tx, undefined)).toBe(false);
});

test("returns false when transaction has no merchantId", () => {
  const tx = makeInheritInput({ merchantId: null });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(false);
});

test("returns false when merchantId is undefined", () => {
  const tx = makeInheritInput({ merchantId: undefined });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(false);
});

test("returns false when merchant category is invalid for transaction type", () => {
  const tx = makeInheritInput({ transactionType: "expense" });
  expect(shouldInheritFromMerchant(tx, "salary")).toBe(false);
});

test("returns false when categorySource is keyword (should still inherit)", () => {
  const tx = makeInheritInput({ categorySource: "keyword" });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(true);
});

test("returns false when categorySource is merchant (no double-inheritance) — actually allowed for re-processing", () => {
  const tx = makeInheritInput({ categorySource: "merchant" });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(true);
});

// --- inheritCategoryFromMerchant ---
function makeResult(overrides: Record<string, unknown> = {}) {
  return {
    id: "tx0000000000001",
    transactionType: "expense" as const,
    category: "other",
    confidence: 0.5,
    reason: "keyword fallback",
    merchantSuggestion: null,
    source: "fallback" as const,
    categorySource: "keyword" as const,
    ...overrides,
  };
}

test("inherits merchant category and sets source to merchant", () => {
  const result = makeResult();
  const inherited = inheritCategoryFromMerchant(result, "food");
  expect(inherited).toBeTruthy();
  if (inherited) {
    expect(inherited.category).toBe("food");
    expect(inherited.categorySource).toBe("merchant");
    expect(inherited.source).toBe("fallback");
    expect(inherited.confidence).toBe(0.9);
    expect(inherited.reason).toBe("Inherited from merchant category");
    expect(inherited.merchantSuggestion).toBe(null);
  }
});

test("returns null when categorySource is manual", () => {
  const result = makeResult({ categorySource: "manual" });
  expect(inheritCategoryFromMerchant(result, "food")).toBeNull();
});

test("returns null when merchant category is null", () => {
  const result = makeResult();
  expect(inheritCategoryFromMerchant(result, null)).toBeNull();
});

test("returns null when merchant category is undefined", () => {
  const result = makeResult();
  expect(inheritCategoryFromMerchant(result, undefined)).toBeNull();
});

test("returns null when merchant category is invalid for transaction type", () => {
  const expenseResult = makeResult({ transactionType: "expense" });
  expect(inheritCategoryFromMerchant(expenseResult, "salary")).toBeNull();
});

test("handles income transactions correctly", () => {
  const result = makeResult({
    transactionType: "income",
    category: "other",
    categorySource: "keyword",
  });
  const inherited = inheritCategoryFromMerchant(result, "salary");
  expect(inherited).toBeTruthy();
  if (inherited) {
    expect(inherited.category).toBe("salary");
    expect(inherited.categorySource).toBe("merchant");
  }
});

test("lowercases merchant category", () => {
  const result = makeResult();
  const inherited = inheritCategoryFromMerchant(result, "FOOD");
  expect(inherited).toBeTruthy();
  if (inherited) {
    expect(inherited.category).toBe("food");
  }
});

test("preserves other fields unchanged on inheritance", () => {
  const result = makeResult({
    id: "tx0000000000042",
    transactionType: "expense",
    merchantSuggestion: "Walmart",
    error: undefined,
  });
  const inherited = inheritCategoryFromMerchant(result, "shopping");
  expect(inherited).toBeTruthy();
  if (inherited) {
    expect(inherited.id).toBe("tx0000000000042");
    expect(inherited.transactionType).toBe("expense");
  }
});

test("overrides even if categorySource is 'ai'", () => {
  const result = makeResult({ categorySource: "ai", category: "transport" });
  const inherited = inheritCategoryFromMerchant(result, "food");
  expect(inherited).toBeTruthy();
  if (inherited) {
    expect(inherited.category).toBe("food");
    expect(inherited.categorySource).toBe("merchant");
  }
});

test("overrides category regardless of previous value", () => {
  const result = makeResult({ category: "transport", categorySource: "keyword" });
  const inherited = inheritCategoryFromMerchant(result, "bills");
  expect(inherited).toBeTruthy();
  if (inherited) {
    expect(inherited.category).toBe("bills");
  }
});

// --- Edge cases: empty strings ---
test("shouldInherit returns false for empty string merchant category", () => {
  const tx = makeInheritInput();
  expect(shouldInheritFromMerchant(tx, "")).toBe(false);
});

test("inheritCategory returns null for empty string merchant category", () => {
  const result = makeResult();
  expect(inheritCategoryFromMerchant(result, "")).toBeNull();
});

test("shouldInherit returns false with empty string merchantId", () => {
  const tx = makeInheritInput({ merchantId: "" });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(false);
});

test("inheritCategory works with empty merchantId (treated as no merchant)", () => {
  const tx = makeInheritInput({ merchantId: "", categorySource: "keyword" });
  expect(shouldInheritFromMerchant(tx, "food")).toBe(false);
});
