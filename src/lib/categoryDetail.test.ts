import { describe, expect, it } from "vitest";

import { buildCategoryDetail } from "@/lib/categoryDetail";
import type { Transaction } from "@/shared/types";

let next = 0;
function tx(patch: Partial<Transaction>): Transaction {
  next += 1;
  return {
    id: `tx${String(next).padStart(13, "0")}`,
    type: "expense",
    description: "Booking",
    amount: 10,
    category: "groceries",
    categorySource: "manual",
    date: "2026-12-01",
    reconciled: false,
    accountId: "acc000000000001",
    accountName: "N26",
    recurringId: null,
    merchant: null,
    created: "",
    updated: "",
    ...patch,
  };
}

const rewe = { id: "mer000000000001", name: "REWE", domain: null, logoUrl: null };

describe("buildCategoryDetail", () => {
  const rows = [
    tx({ amount: 12.5, merchant: rewe }),
    tx({ amount: 40, merchant: rewe, date: "2026-12-03" }),
    tx({ amount: 7.25, description: "  Bäcker  Müller ", accountId: null, accountName: null }),
    tx({ amount: 2.75, description: "bäcker müller" }),
    tx({ amount: 40, category: "transport" }),
    tx({ amount: 500, type: "income", category: "groceries" }),
  ];
  const detail = buildCategoryDetail(rows, "groceries");

  it("sums only the category's expenses and gives its share of all spending", () => {
    expect(detail.total).toBe(62.5);
    expect(detail.count).toBe(4);
    expect(detail.percentage).toBe(61);
  });

  it("lists bookings largest first", () => {
    expect(detail.transactions.map((t) => t.amount)).toEqual([40, 12.5, 7.25, 2.75]);
  });

  it("ranks accounts, naming bookings without one", () => {
    expect(detail.accounts.map((a) => [a.name, a.amount, a.count])).toEqual([
      ["N26", 55.25, 3],
      ["No account", 7.25, 1],
    ]);
  });

  it("ranks merchants and groups the rest by description", () => {
    expect(detail.merchants.map((m) => [m.name, m.amount, m.count, m.percentage])).toEqual([
      ["REWE", 52.5, 2, 84],
      ["Bäcker Müller", 10, 2, 16],
    ]);
  });

  it("answers an unknown category with an empty detail", () => {
    const empty = buildCategoryDetail(rows, "travel");
    expect(empty).toMatchObject({ total: 0, count: 0, percentage: 0, accounts: [] });
  });
});
