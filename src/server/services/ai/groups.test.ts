import { describe, expect, test } from "vitest";

import type { CategorizationRow } from "../../repositories/categorization";
import { groupOpenRows } from "./groups";

let n = 0;
const row = (description: string, amount = 10, category = "other"): CategorizationRow => ({
  id: `row${String(++n).padStart(12, "0")}`,
  userId: "user00000000001",
  type: "expense",
  description,
  remittance: null,
  amount,
  date: "2026-12-01",
  accountName: null,
  category,
  categorySource: "ai",
  categoryStatus: "review",
  merchantId: null,
});

describe("groupOpenRows", () => {
  test("groups rows of one merchant and sums them", () => {
    const groups = groupOpenRows([
      row("Cafe Central Wien", 4.5),
      row("Cafe Central Wien", 5.5),
      row("Baumschule Gruber", 30),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ count: 2, total: 10 });
  });

  test("merges merchants that read alike", () => {
    const groups = groupOpenRows([row("Cafe Central Wien"), row("Cafe Central Wien 1010")]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.samples).toHaveLength(2);
  });

  test("keeps expenses and incomes apart", () => {
    const income = { ...row("Cafe Central Wien"), type: "income" as const };
    expect(groupOpenRows([row("Cafe Central Wien"), income])).toHaveLength(2);
  });

  test("names the most common current category", () => {
    const groups = groupOpenRows([
      row("Baumschule Gruber", 1, "shopping"),
      row("Baumschule Gruber", 1, "shopping"),
      row("Baumschule Gruber"),
    ]);
    expect(groups[0]!.category).toBe("shopping");
  });
});
