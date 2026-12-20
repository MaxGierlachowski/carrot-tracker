import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import NewSeries from "~/app/recurring/new";
import { BankAccountRow } from "~/components/BankAccountRow";
import type { BankAccount } from "@/shared/types";
import { session } from "~/lib/session";
import { mockServer, wrap } from "~/testing";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), dismiss: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const bodyOf = (init: RequestInit) => JSON.parse(String(init.body));

const bankAccount = {
  id: "b1",
  name: "N26 Spaces",
  bankName: "N26 Spaces",
  customName: null,
  iban: "DE89370400440532013000",
  details: null,
  balance: 120,
  accountId: null,
  syncEnabled: true,
  syncFrom: null,
  lastSynced: null,
  lastError: null,
} as unknown as BankAccount;

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com");
  session.applyCookies({ pb_auth: "tok" });
});

describe("Bank account row", () => {
  it("creates a tracker account under a chosen name", async () => {
    const calls = mockServer({
      "GET /api/accounts": () => ({ body: [{ id: "acc1", name: "N26 Main" }] }),
      "PATCH /api/bank/accounts/b1": () => ({ body: { sync: null } }),
    });
    await render(wrap(<BankAccountRow account={bankAccount} canEdit onChanged={jest.fn()} />));
    await fireEvent.press(await screen.findByText("New account…"));
    const name = screen.getByLabelText("New account name");
    await fireEvent.changeText(name, "Savings space");
    await fireEvent.press(screen.getByText("Create and import"));
    await waitFor(() => {
      const patch = calls.find((c) => c.path === "/api/bank/accounts/b1");
      expect(patch && bodyOf(patch.init)).toEqual({ createAccountName: "Savings space" });
    });
  });

  it("sets the first date to import", async () => {
    const calls = mockServer({
      "GET /api/accounts": () => ({ body: [] }),
      "PATCH /api/bank/accounts/b1": () => ({ body: { sync: null } }),
    });
    await render(wrap(<BankAccountRow account={bankAccount} canEdit onChanged={jest.fn()} />));
    await fireEvent.press(screen.getByLabelText("Import N26 Spaces from a date"));
    await waitFor(() => {
      const patch = calls.find((c) => c.path === "/api/bank/accounts/b1");
      expect(patch && bodyOf(patch.init).syncFrom).toMatch(/^\d{4}-01-01$/);
    });
  });
});

describe("New series", () => {
  it("posts the series the form describes", async () => {
    const calls = mockServer({
      "GET /api/categories": () => ({
        body: [{ id: "c1", name: "subscriptions", type: "expense", emoji: "📺" }],
      }),
      "GET /api/accounts": () => ({ body: [] }),
      "POST /api/recurring": () => ({ body: { id: "r1" } }),
    });
    await render(wrap(<NewSeries />));
    await fireEvent.changeText(screen.getByLabelText("Name"), "Netflix");
    await fireEvent.changeText(screen.getByLabelText("Amount"), "13,99");
    await fireEvent.press(await screen.findByText("Subscriptions"));
    await fireEvent.press(screen.getByText("Create series"));
    await waitFor(() => {
      const post = calls.find((c) => c.path === "/api/recurring" && c.init.method === "POST");
      expect(post && bodyOf(post.init)).toMatchObject({
        type: "expense",
        description: "Netflix",
        amount: 13.99,
        category: "subscriptions",
        frequency: "monthly",
      });
    });
  });
});
