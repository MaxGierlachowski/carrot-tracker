import { describe, expect, it } from "vitest";

import {
  budgetStatus,
  budgetTone,
  budgetWindow,
  countedAmount,
  formatBudgetPeriod,
  formatBudgetSpan,
  matchesBudget,
} from "@/lib/budgets";

const christmas = {
  period: "range" as const,
  startDate: "2027-11-01",
  endDate: "2027-12-24",
  amount: 500,
  warnAt: 80,
  amounts: {},
};

describe("budgets", () => {
  it("finds the current period", () => {
    expect(budgetWindow(christmas, "2027-12-10")).toEqual({
      start: "2027-11-01",
      end: "2027-12-24",
    });
    expect(budgetWindow({ ...christmas, period: "monthly" }, "2028-02-10")).toEqual({
      start: "2028-02-01",
      end: "2028-02-29",
    });
    expect(budgetWindow({ ...christmas, period: "yearly" }, "2027-06-01")).toEqual({
      start: "2027-01-01",
      end: "2027-12-31",
    });
  });

  it("adds up spending, gives refunds back and paces the period", () => {
    const status = budgetStatus(
      christmas,
      [
        { id: "a".repeat(15), type: "expense", amount: 400.1 },
        { id: "b".repeat(15), type: "expense", amount: 24.5 },
        { id: "c".repeat(15), type: "income", amount: 12.6 },
      ],
      "2027-12-10",
    );
    expect(status.spent).toBe(412);
    expect(status.left).toBe(88);
    expect(status.tone).toBe("warn");
    expect(status.daysLeft).toBe(14);
    expect(status.isActive).toBe(true);
    expect(status.pace).toBeCloseTo(40 / 54);
  });

  it("counts only the part of a booking that was set", () => {
    const dinner = { id: "d".repeat(15), type: "expense" as const, amount: 185 };
    const budget = { ...christmas, amounts: { [dinner.id]: 100 } };
    expect(countedAmount(budget, dinner)).toBe(100);
    expect(countedAmount({ amounts: { [dinner.id]: 500 } }, dinner)).toBe(185);
    expect(budgetStatus(budget, [dinner], "2027-12-10").spent).toBe(100);
  });

  it("is over once the amount is exceeded and ends after the last day", () => {
    const status = budgetStatus(
      christmas,
      [{ id: "a".repeat(15), type: "expense", amount: 520 }],
      "2027-12-30",
    );
    expect(status.left).toBe(-20);
    expect(status.tone).toBe("over");
    expect(status.daysLeft).toBe(0);
    expect(status.isActive).toBe(false);
    expect(budgetTone(0.5, 0)).toBe("ok");
    expect(budgetTone(0.5, 50)).toBe("warn");
  });

  it("counts expenses of its categories in its dates unless taken out", () => {
    const budget = { categories: ["gifts"], excludedIds: ["x".repeat(15)] };
    const window = { start: "2027-11-01", end: "2027-12-24" };
    const row = {
      id: "a".repeat(15),
      type: "expense" as const,
      category: "gifts",
      date: "2027-12-01",
    };
    expect(matchesBudget(budget, row, window)).toBe(true);
    expect(matchesBudget(budget, { ...row, date: "2027-12-25" }, window)).toBe(false);
    expect(matchesBudget(budget, { ...row, type: "income" }, window)).toBe(false);
    expect(matchesBudget(budget, { ...row, category: "food" }, window)).toBe(false);
    expect(matchesBudget(budget, { ...row, id: "x".repeat(15) }, window)).toBe(false);
  });

  it("words the period", () => {
    expect(formatBudgetPeriod(christmas)).toBe("1 Nov to 24 Dec 2027");
    const status = budgetStatus(christmas, [], "2027-12-10");
    expect(formatBudgetSpan(christmas, status)).toBe("1 Nov to 24 Dec 2027 · 14 days left");
    const monthly = { ...christmas, period: "monthly" as const };
    expect(formatBudgetSpan(monthly, budgetStatus(monthly, [], "2027-12-10"))).toBe(
      "Every month · December",
    );
  });
});
