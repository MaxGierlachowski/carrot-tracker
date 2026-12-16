import { describe, expect, it } from "vitest";

import { compactSubLine } from "./rowDisplay";
import { spendingBars } from "./spendingBars";
import type { TransactionRow } from "./transactionQuery";

const describeCategory = (name: string) => ({ label: name.toUpperCase(), emoji: "•" });
const total = (category: string, amount: number) => ({ category, amount, count: 1, percentage: 0 });

describe("spendingBars", () => {
  it("shows the four largest and folds the rest into one bar", () => {
    const bars = spendingBars(
      [
        total("a", 100),
        total("b", 50),
        total("c", 40),
        total("d", 30),
        total("e", 20),
        total("f", 5),
      ],
      describeCategory,
    );
    expect(bars.map((b) => b.label)).toEqual(["A", "B", "C", "D", "2 more"]);
    expect(bars.at(-1)).toMatchObject({ amount: 25, isRest: true, color: "bg-input" });
    expect(bars[0]!.fill).toBe(1);
    expect(bars[1]!.fill).toBe(0.5);
  });

  it("leaves out categories without spending", () => {
    expect(spendingBars([total("a", 0)], describeCategory)).toEqual([]);
  });
});

describe("compactSubLine", () => {
  const row = {
    type: "expense",
    category: "food",
    accountName: "N26 Main",
    recurringId: null,
  } as TransactionRow;

  it("puts the category before the account", () => {
    expect(compactSubLine(row, describeCategory)).toBe("• FOOD · N26 Main");
  });

  it("says recurring instead of the account for a series booking", () => {
    expect(compactSubLine({ ...row, recurringId: "r1" }, describeCategory)).toBe(
      "• FOOD · Recurring",
    );
  });

  it("shows the route of a transfer", () => {
    const transfer = {
      ...row,
      type: "transfer",
      transferPair: { fromAccountName: "Main", toAccountName: "Savings" },
    } as TransactionRow;
    expect(compactSubLine(transfer, describeCategory)).toBe("Main → Savings");
  });
});
