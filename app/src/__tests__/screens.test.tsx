import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import Add from "~/app/add";
import SignIn from "~/app/sign-in";
import { session } from "~/lib/session";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));

type Handler = (init: RequestInit) => { status?: number; body: unknown; setCookie?: string };

/** Answers fetches by path, and records what was sent. */
function mockServer(routes: Record<string, Handler>) {
  const calls: { path: string; init: RequestInit }[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const path = new URL(url).pathname;
    calls.push({ path, init });
    const route = routes[`${init.method ?? "GET"} ${path}`];
    const { status = 200, body, setCookie } = route ? route(init) : { status: 404, body: {} };
    const headers = new Headers(setCookie ? { "set-cookie": setCookie } : {});
    return new Response(JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  return calls;
}

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com");
  session.signOut();
});

describe("Sign in", () => {
  it("signs in with the web account and keeps the session", async () => {
    mockServer({
      "POST /api/auth/login": () => ({
        body: { user: { id: "u1", email: "max@example.com", name: "Max", verified: true } },
        setCookie: "pb_auth=tok; Path=/; HttpOnly, current_tracker_id=t1; Path=/",
      }),
    });
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "max@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "secret");
    await fireEvent.press(screen.getByText("Sign in"));
    await waitFor(() => expect(session.isSignedIn()).toBe(true));
    expect(session.get().user?.name).toBe("Max");
  });

  it("shows the server's message when the password is wrong", async () => {
    mockServer({
      "POST /api/auth/login": () => ({
        status: 400,
        body: { error: "Invalid email or password.", code: "invalid_credentials" },
      }),
    });
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "max@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "wrong");
    await fireEvent.press(screen.getByText("Sign in"));
    expect(await screen.findByText("Invalid email or password.")).toBeTruthy();
    expect(session.isSignedIn()).toBe(false);
  });
});

describe("Add transaction", () => {
  const routes: Record<string, Handler> = {
    "GET /api/accounts": () => ({
      body: { data: [{ id: "acc000000000001", name: "N26 Main", iban: null }] },
    }),
    "GET /api/categories": () => ({
      body: { data: [{ id: "cat000000000001", name: "food", type: "expense", emoji: "🍕" }] },
    }),
    "POST /api/transactions": () => ({ status: 201, body: { data: { id: "tx0000000000001" } } }),
  };

  it("checks the draft with the web's rules before saving", async () => {
    mockServer(routes);
    await render(wrap(<Add />));
    await fireEvent.press(screen.getByText("Save expense"));
    expect(await screen.findByText("Enter an amount above zero, e.g. 42,90.")).toBeTruthy();
  });

  it("saves a booking to the first account with the picked category", async () => {
    const calls = mockServer(routes);
    await render(wrap(<Add />));
    await screen.findByText("N26 Main");
    await fireEvent.changeText(screen.getByLabelText("Amount in euros"), "12,50");
    await fireEvent.changeText(screen.getByPlaceholderText("e.g. REWE Markt"), "Bäckerei");
    await fireEvent.press(await screen.findByText("Food & Dining"));
    await fireEvent.press(screen.getByText("Save expense"));

    await waitFor(() => expect(calls.some((c) => c.path === "/api/transactions")).toBe(true));
    const sent = calls.find((c) => c.path === "/api/transactions")!;
    expect(JSON.parse(String(sent.init.body))).toMatchObject({
      type: "expense",
      description: "Bäckerei",
      amount: 12.5,
      category: "food",
      accountId: "acc000000000001",
      categorySource: "manual",
    });
  });
});
