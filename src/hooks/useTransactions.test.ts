import { describe, expect, it } from "vitest";

import type { FilterState } from "@/components/react/TransactionFilters";

import { sameFilters } from "./useTransactions";

const base: FilterState = {
  search: "",
  categories: [],
  sortBy: "date",
  sortOrder: "desc",
  dateRange: undefined,
  aiCategorized: false,
};

describe("sameFilters", () => {
  it("treats a fresh copy of the same state as unchanged", () => {
    expect(sameFilters(base, { ...base, categories: [] })).toBe(true);
  });

  it("compares date ranges by value, not by identity", () => {
    const range = { from: new Date("2026-01-01"), to: new Date("2026-01-31") };
    const equal = { from: new Date("2026-01-01"), to: new Date("2026-01-31") };
    expect(sameFilters({ ...base, dateRange: range }, { ...base, dateRange: equal })).toBe(true);
    expect(sameFilters({ ...base, dateRange: range }, base)).toBe(false);
  });

  it("notices a changed field", () => {
    expect(sameFilters(base, { ...base, search: "netflix" })).toBe(false);
    expect(sameFilters(base, { ...base, sortBy: "amount" })).toBe(false);
    expect(sameFilters(base, { ...base, sortOrder: "asc" })).toBe(false);
    expect(sameFilters(base, { ...base, aiCategorized: true })).toBe(false);
  });

  it("compares the category selection element by element", () => {
    const food = { ...base, categories: ["food"] };
    expect(sameFilters(food, { ...base, categories: ["food"] })).toBe(true);
    expect(sameFilters(food, { ...base, categories: ["transport"] })).toBe(false);
    expect(sameFilters(food, { ...base, categories: ["food", "transport"] })).toBe(false);
  });
});
