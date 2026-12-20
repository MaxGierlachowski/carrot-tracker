import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import More from "~/app/(tabs)/more";
import BankSync from "~/app/bank";
import ImportStatement from "~/app/import";
import TrackerSettings from "~/app/settings/tracker";
import Trips from "~/app/trips";
import { completeBankLink, parseBankReturn } from "~/lib/bankLink";
import { session } from "~/lib/session";
import { mockServer, wrap } from "~/testing";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  Stack: { Screen: () => null },
  useLocalSearchParams: () => ({}),
}));
jest.mock("expo-web-browser", () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: "file:///statement.csv", name: "statement.csv", mimeType: "text/csv" }],
  })),
}));

const trackers = (role: "owner" | "member") => () => ({
  body: { data: [{ id: "t1", name: "Home", role }], currentTrackerId: "t1" },
});

const bodyOf = (init: RequestInit) => JSON.parse(String(init.body));

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com");
  session.applyCookies({ pb_auth: "tok" });
});

describe("Bank link", () => {
  it("reads the bank's answer from the return URL", () => {
    expect(parseBankReturn("carrottracker://bank-callback?state=app-abc&code=x%2By")).toEqual({
      state: "app-abc",
      code: "x+y",
      error: undefined,
    });
    expect(parseBankReturn("https://example.com/?state=1")).toBeNull();
  });

  it("finishes a connection once even when the answer arrives twice", async () => {
    const calls = mockServer({
      "POST /api/bank/complete": () => ({ body: { data: { outcome: "connected" } } }),
    });
    const answer = { state: "app-once", code: "c" };
    const [first, second] = await Promise.all([completeBankLink(answer), completeBankLink(answer)]);
    expect([first, second]).toEqual(["connected", "connected"]);
    expect(calls.filter((c) => c.path === "/api/bank/complete")).toHaveLength(1);
  });
});

describe("More", () => {
  it("lists every web menu entry for the owner", async () => {
    mockServer({ "GET /api/trackers": trackers("owner") });
    await render(wrap(<More />));
    for (const label of ["Trips", "Budgets", "Import CSV", "Bank sync", "AI categorization"]) {
      expect(await screen.findByText(label)).toBeTruthy();
    }
  });

  it("hides the owner's settings from members", async () => {
    mockServer({ "GET /api/trackers": trackers("member") });
    await render(wrap(<More />));
    expect(await screen.findByText("Connect Claude (MCP)")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Admin and data")).toBeNull());
  });
});

describe("Trips", () => {
  it("shows each trip with what it cost and creates new ones", async () => {
    const calls = mockServer({
      "GET /api/trips": () => ({
        body: {
          data: [
            {
              id: "trip1",
              title: "Lisbon",
              description: null,
              coverPhotoUrl: null,
              startDate: "2026-05-01",
              endDate: "2026-05-04",
              transactionIds: ["a", "b"],
            },
          ],
        },
      }),
      "GET /api/trips/totals": () => ({
        body: { data: [{ tripId: "trip1", count: 2, expenses: 420, income: 0 }] },
      }),
      "POST /api/trips": () => ({ status: 201, body: { data: { id: "trip2" } } }),
    });
    await render(wrap(<Trips />));
    expect(await screen.findByText("Lisbon")).toBeTruthy();
    expect(screen.getByText(/2 bookings/)).toBeTruthy();

    await fireEvent.press(screen.getByText("New trip"));
    await fireEvent.changeText(screen.getByPlaceholderText("Lisbon weekend"), "Rome");
    await fireEvent.press(screen.getByText("Create trip"));
    await waitFor(() =>
      expect(calls.some((c) => c.path === "/api/trips" && c.init.method === "POST")).toBe(true),
    );
    const post = calls.find((c) => c.init.method === "POST")!;
    expect(bodyOf(post.init)).toMatchObject({ title: "Rome", startDate: null });
  });
});

describe("Tracker and members", () => {
  it("lets the owner invite someone by email", async () => {
    const calls = mockServer({
      "GET /api/trackers": trackers("owner"),
      "GET /api/trackers/t1/members": () => ({
        body: {
          data: {
            members: [
              {
                userId: "u1",
                email: "max@example.com",
                name: "Max",
                role: "owner",
                joined: "2026-01-01",
              },
            ],
            invitations: [],
            isOwner: true,
          },
        },
      }),
      "POST /api/trackers/t1/invite": () => ({ status: 201, body: { data: { id: "i1" } } }),
    });
    await render(wrap(<TrackerSettings />));
    await fireEvent.changeText(
      await screen.findByPlaceholderText("name@example.com"),
      "diana@example.com",
    );
    await fireEvent.press(screen.getByText("Send invitation"));
    await waitFor(() => expect(calls.some((c) => c.path === "/api/trackers/t1/invite")).toBe(true));
    const invite = calls.find((c) => c.path === "/api/trackers/t1/invite")!;
    expect(bodyOf(invite.init)).toEqual({ email: "diana@example.com" });
  });
});

describe("Bank sync", () => {
  it("maps a bank account to a tracker account", async () => {
    const calls = mockServer({
      "GET /api/trackers": trackers("owner"),
      "GET /api/accounts": () => ({ body: { data: [{ id: "acc1", name: "Giro", iban: null }] } }),
      "GET /api/bank/connections": () => ({
        body: {
          configured: true,
          data: [
            {
              id: "c1",
              bankName: "N26",
              country: "AT",
              status: "active",
              validUntil: null,
              lastSynced: null,
              lastError: null,
              userId: "u1",
              accounts: [
                {
                  id: "ba1",
                  connectionId: "c1",
                  name: "Main",
                  bankName: "Main",
                  customName: null,
                  details: null,
                  iban: "AT00",
                  currency: "EUR",
                  balance: null,
                  balanceAt: null,
                  accountId: null,
                  syncEnabled: false,
                  syncFrom: null,
                  lastBookingDate: null,
                  lastSynced: null,
                  lastError: null,
                },
              ],
            },
          ],
        },
      }),
      "PATCH /api/bank/accounts/ba1": () => ({ body: { data: { sync: null } } }),
    });
    await render(wrap(<BankSync />));
    expect(await screen.findByText("N26")).toBeTruthy();
    await fireEvent.press(await screen.findByText("Giro"));
    await waitFor(() => expect(calls.some((c) => c.path === "/api/bank/accounts/ba1")).toBe(true));
    const patch = calls.find((c) => c.path === "/api/bank/accounts/ba1")!;
    expect(bodyOf(patch.init)).toEqual({ accountId: "acc1" });
  });
});

describe("Import statement", () => {
  it("reads a CSV, lets rows be left out and imports the rest", async () => {
    const row = (description: string, amount: number) => ({
      csvTransaction: { date: "2026-12-01", description, amount },
      type: "expense",
      matched: null,
      confidence: 0,
      suggestedCategory: "groceries",
    });
    const calls = mockServer({
      "GET /api/accounts": () => ({ body: { data: [] } }),
      "POST /api/statements/upload": () => ({
        body: {
          data: {
            totalTransactions: 2,
            matched: [],
            unmatched: [row("Billa", -12.5), row("Spar", -8)],
            errors: [],
          },
        },
      }),
      "POST /api/statements/add-new": () => ({
        status: 201,
        body: { data: { created: 1, skipped: 0, skippedDuplicates: 0 } },
      }),
    });
    await render(wrap(<ImportStatement />));
    await fireEvent.press(screen.getByText("Choose CSV file"));
    await fireEvent.press(await screen.findByText("Spar"));
    await fireEvent.press(screen.getByText("Import 1"));
    expect(await screen.findByText("Import finished")).toBeTruthy();
    const added = calls.find((c) => c.path === "/api/statements/add-new")!;
    expect(
      bodyOf(added.init).transactions.map((t: { description: string }) => t.description),
    ).toEqual(["Billa"]);
  });
});
