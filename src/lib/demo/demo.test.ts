import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, createApiClient } from "@/lib/api-client";
import type { SyncOutcome } from "@/lib/bankSync";
import { shiftDays } from "@/lib/dates";
import { setLanguageSource } from "@/lib/i18n";
import type { StatementRow, UploadResponse } from "@/lib/statementImport";
import type { TransactionPage } from "@/lib/transactionQuery";
import { recordId } from "@/shared/schemas";
import type {
  BankConnection,
  BudgetDetail,
  BudgetSummary,
  Id,
  OpenGroup,
  RecurringSuggestion,
  RecurringTemplate,
  Summary,
  SupportMessage,
  Transaction,
} from "@/shared/types";

import { createDemoFetch } from ".";
import { createDemoState, type DemoState, today } from "./seed";

type CategoryTotals = { categories: unknown[] };

function startDemo() {
  let state: DemoState | null = null;
  const fetch = createDemoFetch({ read: () => state, write: (next) => (state = next) });
  const api = createApiClient({ fetch, baseUrl: () => "https://server.example" });
  const bookings = async (params: Record<string, unknown> = {}) =>
    (await api.get<TransactionPage>("/api/transactions", { perPage: 200, ...params })).data;
  return { api, bookings, state: () => state! };
}

afterEach(() => {
  setLanguageSource(() => "en");
  vi.useRealTimers();
});

describe("sample data", () => {
  it("uses ids the shared schemas accept, each once", () => {
    const state = createDemoState();
    const { accounts, categories, transactions, series, trips, budgets, budgetItems } = state;
    const all = [accounts, categories, transactions, series, trips, budgets, budgetItems].flat();
    for (const { id } of all) expect(recordId.safeParse(id).success, id).toBe(true);
    expect(new Set(all.map((entry) => entry.id)).size).toBe(all.length);
  });

  it("speaks the language of the visitor", () => {
    setLanguageSource(() => "de");
    expect(createDemoState().accounts[0]!.name).toBe("Girokonto");
    setLanguageSource(() => "en");
    expect(createDemoState().accounts[0]!.name).toBe("Checking account");
  });

  // The dates move with the calendar, and every day has to look good.
  it.each([
    "2027-01-01",
    "2027-02-28",
    "2027-03-31",
    "2027-05-02",
    "2027-06-08",
    "2027-08-15",
    "2027-10-22",
  ])("fills every screen on %s", async (date) => {
    vi.useFakeTimers({ now: new Date(`${date}T12:00:00`), toFake: ["Date"] });
    const { api, bookings } = startDemo();
    const { totalIncome, totalExpenses } = await api.get<Summary>("/api/summary");
    expect(totalIncome).toBeGreaterThan(totalExpenses);
    expect((await bookings()).length).toBeGreaterThan(50);
    const byCategory = await api.get<CategoryTotals>("/api/statistics/by-category");
    expect(byCategory.categories.length).toBeGreaterThan(3);
    for (const path of ["accounts", "trips", "recurring/upcoming", "ai/open-groups"]) {
      expect(await api.get(`/api/${path}`), path).not.toHaveLength(0);
    }
    expect(await api.get("/api/recurring/suggestions")).toHaveLength(2);
    const budgets = await api.get<BudgetSummary[]>("/api/budgets");
    for (const { budget } of budgets) {
      const { transactions } = await api.get<BudgetDetail>(`/api/budgets/${budget.id}`);
      expect(transactions.length, budget.title).toBeGreaterThan(0);
    }
    const statement = await api.upload<UploadResponse>("/api/statements/upload", new FormData());
    expect(statement.matched).toHaveLength(2);
  });

  it("leaves transfers between own accounts out of the totals", async () => {
    const { api } = startDemo();
    const page = await api.get<TransactionPage>("/api/transactions");
    expect(page.transferPairs).toHaveLength(3);
  });
});

describe("changes", () => {
  const coffee = { type: "expense", description: "Coffee", amount: 3.2, category: "food" };

  it("adds, edits and deletes a booking", async () => {
    const { api, bookings } = startDemo();
    const { id } = await api.post<Transaction>("/api/transactions", { ...coffee, date: today() });
    expect(await bookings({ search: "coffee" })).toHaveLength(1);
    await api.patch(`/api/transactions/${id}`, { amount: 4 });
    expect((await api.get<Transaction>(`/api/transactions/${id}`)).amount).toBe(4);
    await api.delete(`/api/transactions/${id}`);
    expect(await bookings({ search: "coffee" })).toHaveLength(0);
  });

  it("refuses invalid input like the server", async () => {
    const { api } = startDemo();
    const call = api.post("/api/transactions", { ...coffee, amount: -1, date: today() });
    await expect(call).rejects.toMatchObject({ status: 400 });
  });

  it("books a new series up to today, and not again after one was deleted", async () => {
    const { api, state } = startDemo();
    const { id } = await api.post<RecurringTemplate>("/api/recurring", {
      ...coffee,
      frequency: "weekly",
      startDate: shiftDays(today(), -21),
    });
    await api.get("/api/summary");
    const rows = () => state().transactions.filter((tx) => tx.recurringId === id);
    expect(rows()).toHaveLength(4);
    await api.delete(`/api/transactions/${rows()[1]!.id}?mode=single`);
    await api.get("/api/summary");
    expect(rows()).toHaveLength(3);
    await api.delete(`/api/recurring/${id}?deleteOccurrences=true`);
    expect(rows()).toHaveLength(0);
  });

  it("splits a series when an edit reaches the later payments", async () => {
    const { api, state } = startDemo();
    await api.get("/api/summary");
    const rent = state().series.find((s) => s.description === "Rent")!;
    const rows = () => state().transactions.filter((tx) => tx.description.startsWith("Rent"));
    const { id, date } = rows()[3]!;
    await api.patch(`/api/transactions/${id}?mode=future`, { amount: 1000 });
    await api.get("/api/summary");
    expect(
      rows()
        .filter((tx) => tx.amount === 1000)
        .every((tx) => tx.date >= date),
    ).toBe(true);
    expect(rows().filter((tx) => tx.recurringId === rent.id)).toHaveLength(3);
  });

  it("turns a suggestion into a series", async () => {
    const { api } = startDemo();
    const [first] = await api.get<RecurringSuggestion[]>("/api/recurring/suggestions");
    await api.post("/api/recurring/suggestions/accept", { id: first!.id });
    expect(await api.get("/api/recurring/suggestions")).toHaveLength(1);
  });

  it("learns a rule from a category picked by hand", async () => {
    const { api } = startDemo();
    const groups = await api.get<OpenGroup[]>("/api/ai/open-groups");
    await api.post("/api/transactions/bulk", {
      action: "setCategory",
      ids: groups[0]!.ids,
      value: "shopping",
    });
    expect(await api.get("/api/ai/open-groups")).toHaveLength(groups.length - 1);
    expect(await api.get("/api/ai/rules")).toHaveLength(1);
  });

  it("finds one new booking per bank sync", async () => {
    const { api, state } = startDemo();
    const { data } = await api.get<{ data: BankConnection[] }>("/api/bank/connections");
    const before = state().transactions.length;
    const outcome = await api.post<SyncOutcome>(`/api/bank/connections/${data[0]!.id}/sync`);
    expect(outcome.status).toBe("ok");
    expect(state().transactions.length).toBe(before + 1);
  });

  it("imports its sample statement, recognising what is already booked", async () => {
    const { api, bookings } = startDemo();
    const { matched, unmatched } = await api.upload<UploadResponse>(
      "/api/statements/upload",
      new FormData(),
    );
    expect([matched?.length, unmatched?.length]).toEqual([2, 4]);
    const toBooking = ({ csvTransaction, type, suggestedCategory }: StatementRow) => ({
      ...csvTransaction,
      amount: Math.abs(csvTransaction.amount),
      type,
      category: suggestedCategory,
    });
    await api.post("/api/statements/add-new", { transactions: unmatched!.map(toBooking) });
    expect(await bookings({ search: "Flower Shop" })).toHaveLength(1);
  });

  it("deletes everything on request", async () => {
    const { api, bookings } = startDemo();
    const { members } = await api.get<{ members: { userId: Id }[] }>("/api/trackers/x/members");
    expect(members).toHaveLength(2);
    await api.post("/api/admin/clear-data", { confirm: "DELETE" });
    expect(await bookings()).toHaveLength(0);
  });
});

it("answers in the support chat itself", async () => {
  const { api } = startDemo();
  expect(await api.get("/api/support/status")).toEqual({ enabled: true });
  const chat = await api.post<SupportMessage[]>("/api/support/messages", { text: "Hello" });
  expect(chat.map((m) => m.isFromTeam)).toEqual([false, true]);
});

describe("deleting the account", () => {
  it("says who takes over, accepts any password and starts over", async () => {
    const { api, bookings } = startDemo();
    expect(await api.get("/api/account/deletion")).toEqual({
      deleted: [],
      kept: [{ name: "My Tracker", newOwner: "Alex" }],
    });
    const before = (await bookings()).length;
    await api.post("/api/admin/clear-data", { confirm: "DELETE" });
    await api.post("/api/account/deletion", { password: "anything" });
    expect(await bookings()).toHaveLength(before);
  });
});

describe("what needs a server", () => {
  it.each(["/api/trackers", "/api/bank/connections", "/api/something/new"])(
    "says that %s is not available",
    async (path) => {
      const call = startDemo().api.post(path, {});
      await expect(call).rejects.toThrow(ApiError);
      await expect(call).rejects.toThrow("Not available in the demo");
    },
  );
});
