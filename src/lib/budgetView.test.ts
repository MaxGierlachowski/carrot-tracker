import { describe, expect, it } from "vitest";

import type { BudgetItem, BudgetStatus, Transaction } from "@/shared/types";

import {
  budgetBody,
  budgetDraftOf,
  budgetNotes,
  budgetTotals,
  countedPart,
  itemBody,
  itemChoices,
  itemLine,
} from "./budgetView";

const status = {
  windowStart: "2026-12-01",
  windowEnd: "2026-12-31",
  spent: 120,
  left: 380,
  share: 0.24,
  pace: 0.5,
  tone: "ok",
  daysLeft: 10,
  isActive: true,
  count: 2,
} satisfies BudgetStatus;

const tx = (id: string, amount: number, type: Transaction["type"] = "expense") =>
  ({ id, amount, type, description: id, date: "2026-12-10" }) as Transaction;

const item = (patch: Partial<BudgetItem>): BudgetItem => ({
  id: "i1",
  budgetId: "b1",
  title: "Mum",
  note: null,
  plannedAmount: 80,
  done: false,
  transactionIds: [],
  surpriseUntil: null,
  isHidden: false,
  isMine: true,
  ...patch,
});

describe("budgetBody", () => {
  it("asks for dates on a range budget", () => {
    const draft = { ...budgetDraftOf(), title: "Gifts", amount: "500" };
    expect(budgetBody(draft).error).toMatch(/first and the last day/);
  });

  it("drops the dates of a monthly budget", () => {
    const draft = {
      ...budgetDraftOf(),
      title: " Food ",
      amount: "300",
      period: "monthly" as const,
    };
    expect(budgetBody(draft).body).toMatchObject({
      title: "Food",
      amount: 300,
      startDate: null,
      endDate: null,
      warnAt: 80,
      itemsEnabled: false,
    });
  });
});

describe("item list", () => {
  const items = [item({ transactionIds: ["t1"] }), item({ id: "i2", plannedAmount: 50 })];
  const transactions = [tx("t1", 70), tx("t2", 50), tx("t3", 10, "income")];

  it("adds up the plan and what was bought off the list", () => {
    expect(budgetTotals(status, items, transactions)).toMatchObject({
      planned: 130,
      bought: 1,
      openCount: 1,
      stillPlanned: 50,
      freeAfterPlan: 330,
      offList: 40,
      perDay: 38,
    });
  });

  it("counts part of a booking and the money that came back", () => {
    const totals = budgetTotals(status, items, transactions, { t2: 20, t3: 4 });
    expect(totals).toMatchObject({ offList: 16, moneyBack: 4 });
    const part = countedPart({ amounts: { t2: 20 } }, transactions[1]);
    expect(part.amount).toBe(20);
    expect(part.ofTotal).toMatch(/^of 50,00\s€$/);
  });

  it("offers only expenses no other item uses", () => {
    expect(itemChoices(items, transactions, items[1]).map((t) => t.id)).toEqual(["t2"]);
  });

  it("names the reveal day of a surprise", () => {
    expect(itemLine(item({ surpriseUntil: "2026-12-25" }))).toBe(
      "Not bought yet · surprise until 25 Dec",
    );
    expect(itemLine(item({ surpriseUntil: "2026-12-25", isHidden: true }))).toBe(
      "Revealed on 25 Dec",
    );
  });

  it("needs a title for an item", () => {
    const draft = { title: "", note: "", planned: "", surpriseUntil: "", transactionIds: [] };
    expect(itemBody(draft).error).toBeDefined();
    expect(itemBody({ ...draft, title: "Dad" }).body).toMatchObject({ plannedAmount: 0 });
  });
});

describe("budgetNotes", () => {
  it("offers to count a suggested booking", () => {
    const suggestion = {
      budgetId: "b1",
      budgetTitle: "Gifts",
      budgetEmoji: null,
      transaction: tx("t9", 20),
      status,
    };
    const [note] = budgetNotes({ counted: [], suggested: [suggestion] });
    expect(note.include).toEqual({ budgetId: "b1", transactionId: "t9" });
    expect(note.title).toBe("Part of Gifts?");
  });
});
