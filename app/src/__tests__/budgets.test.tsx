import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Budgets from "~/app/budgets";
import BudgetScreen from "~/app/budgets/[id]";
import { SurpriseField } from "~/components/SurpriseField";
import type { BudgetDetail, BudgetSummary } from "@/shared/types";
import { session } from "~/lib/session";
import { mockServer, wrap } from "~/testing";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: "bud1" }),
  Stack: { Screen: () => null },
}));

const bodyOf = (init: RequestInit) => JSON.parse(String(init.body));

const summary: BudgetSummary = {
  budget: {
    id: "bud1",
    title: "Christmas gifts",
    emoji: "🎁",
    amount: 500,
    period: "range",
    startDate: "2026-12-01",
    endDate: "2026-12-24",
    categories: ["gifts"],
    transactionIds: [],
    excludedIds: [],
    askOnMatch: true,
    notifyEach: true,
    warnAt: 80,
    itemsEnabled: true,
    amounts: {},
  },
  status: {
    windowStart: "2026-12-01",
    windowEnd: "2026-12-24",
    spent: 120,
    left: 380,
    share: 0.24,
    pace: 0.8,
    tone: "ok",
    daysLeft: 5,
    isActive: true,
    count: 1,
  },
};

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com");
  session.applyCookies({ pb_auth: "tok" });
});

describe("Budgets", () => {
  it("shows each budget with what is left and creates new ones", async () => {
    const calls = mockServer({
      "GET /api/budgets": () => ({ body: { data: [summary] } }),
      "GET /api/categories": () => ({ body: [] }),
      "POST /api/budgets": () => ({ body: { data: { ...summary.budget, id: "bud2" } } }),
    });
    await render(wrap(<Budgets />));
    expect(await screen.findByText("Christmas gifts")).toBeTruthy();
    expect(screen.getByText("380 € left")).toBeTruthy();

    await fireEvent.press(screen.getByText("New budget"));
    await fireEvent.changeText(screen.getByPlaceholderText("e.g. Christmas gifts 2027"), "Food");
    await fireEvent.changeText(screen.getByPlaceholderText("500,00 €"), "300");
    await fireEvent.press(screen.getByText("Every month"));
    await fireEvent.press(screen.getByText("Create budget"));
    await waitFor(() => {
      const post = calls.find((c) => c.path === "/api/budgets" && c.init.method === "POST");
      expect(post && bodyOf(post.init)).toMatchObject({
        title: "Food",
        amount: 300,
        period: "monthly",
        startDate: null,
      });
    });
  });

  it("lists the gift list with a surprise and adds an item", async () => {
    const detail: BudgetDetail = {
      ...summary,
      items: [
        {
          id: "it1",
          budgetId: "bud1",
          title: "Mum",
          note: null,
          plannedAmount: 80,
          done: false,
          transactionIds: [],
          surpriseUntil: "2026-12-25",
          isHidden: false,
          isMine: true,
        },
      ],
      transactions: [],
    };
    const calls = mockServer({
      "GET /api/budgets/bud1": () => ({ body: { data: detail } }),
      "GET /api/categories": () => ({ body: [] }),
      "POST /api/budgets/bud1/items": () => ({ body: { data: { id: "it2" } } }),
    });
    await render(wrap(<BudgetScreen />));
    expect(await screen.findByText("Mum")).toBeTruthy();
    expect(screen.getByText("Not bought yet · surprise until 25 Dec")).toBeTruthy();

    await fireEvent.press(screen.getByText("Add item"));
    await fireEvent.changeText(screen.getByPlaceholderText("e.g. Mum"), "Dad");
    await fireEvent.changeText(screen.getByPlaceholderText("80,00 €"), "50");
    await fireEvent.press(screen.getByText("Add item"));
    await waitFor(() => {
      const post = calls.find((c) => c.path === "/api/budgets/bud1/items");
      expect(post && bodyOf(post.init)).toEqual({
        title: "Dad",
        note: null,
        plannedAmount: 50,
        surpriseUntil: null,
      });
    });
  });
});

describe("Surprise switch", () => {
  it("defaults the reveal day to Christmas", async () => {
    const onChange = jest.fn();
    await render(wrap(<SurpriseField value="" onChange={onChange} />));
    await fireEvent(screen.getByLabelText("Keep it a surprise"), "valueChange", true);
    expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-12-25$/));
  });
});
