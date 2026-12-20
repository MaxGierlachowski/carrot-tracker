import { describe, expect, it } from "vitest";

import {
  createBudgetBody,
  transactionQuery,
  updateBudgetBody,
  updateBudgetItemBody,
} from "./schemas";

describe("transactionQuery", () => {
  describe("sortBy", () => {
    it("keeps a known sort field", () => {
      expect(transactionQuery.parse({ sortBy: "amount" }).sortBy).toBe("amount");
    });

    it("falls back to date for a value this build does not know", () => {
      // The value a stale client bundle sent; rejecting it blanked the list.
      expect(transactionQuery.parse({ sortBy: "transaction_date" }).sortBy).toBe("date");
    });

    it("falls back to date when absent or not a string", () => {
      expect(transactionQuery.parse({}).sortBy).toBe("date");
      expect(transactionQuery.parse({ sortBy: 7 }).sortBy).toBe("date");
    });
  });

  describe("category", () => {
    it("is empty when absent", () => {
      expect(transactionQuery.parse({}).category).toEqual([]);
    });

    it("accepts a single category", () => {
      expect(transactionQuery.parse({ category: "food" }).category).toEqual(["food"]);
    });

    it("splits a comma-joined list and trims each entry", () => {
      expect(transactionQuery.parse({ category: "food, transport ,shopping" }).category).toEqual([
        "food",
        "transport",
        "shopping",
      ]);
    });

    it("accepts repeated parameters", () => {
      expect(transactionQuery.parse({ category: ["food", "transport"] }).category).toEqual([
        "food",
        "transport",
      ]);
    });

    it("drops empty entries", () => {
      expect(transactionQuery.parse({ category: "food,,  ," }).category).toEqual(["food"]);
    });
  });

  describe("aiCategorized", () => {
    it('reads the string "false" as false', () => {
      expect(transactionQuery.parse({ aiCategorized: "false" }).aiCategorized).toBe(false);
    });

    it('reads the string "true" as true', () => {
      expect(transactionQuery.parse({ aiCategorized: "true" }).aiCategorized).toBe(true);
    });

    it("defaults to false", () => {
      expect(transactionQuery.parse({}).aiCategorized).toBe(false);
    });
  });

  describe("type and categoryStatus", () => {
    it("accepts transfer as a list type", () => {
      expect(transactionQuery.parse({ type: "transfer" }).type).toBe("transfer");
    });

    it("filters by category status", () => {
      expect(transactionQuery.parse({ categoryStatus: "review" }).categoryStatus).toBe("review");
      expect(() => transactionQuery.parse({ categoryStatus: "maybe" })).toThrow();
    });
  });
});

describe("budgets", () => {
  it("fills defaults on create but leaves an edit's missing fields alone", () => {
    const created = createBudgetBody.parse({ title: "Gifts", amount: 500, period: "yearly" });
    expect(created.warnAt).toBe(80);
    expect(created.categories).toEqual([]);
    expect(updateBudgetBody.parse({ title: "Gifts" })).toEqual({ title: "Gifts" });
    expect(updateBudgetItemBody.parse({ transactionIds: [] })).toEqual({ transactionIds: [] });
  });

  it("needs both dates, in order, for a date range", () => {
    const base = { title: "Gifts", amount: 500, period: "range" };
    expect(() => createBudgetBody.parse(base)).toThrow();
    expect(() =>
      createBudgetBody.parse({ ...base, startDate: "2027-12-24", endDate: "2027-11-01" }),
    ).toThrow();
    expect(
      createBudgetBody.parse({ ...base, startDate: "2027-11-01", endDate: "2027-12-24" }).period,
    ).toBe("range");
  });
});
