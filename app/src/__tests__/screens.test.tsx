import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Add from "~/app/add";
import SignIn from "~/app/sign-in";
import { session } from "~/lib/session";
import { type Handler, mockServer, wrap } from "~/testing";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));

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
    await fireEvent.press(screen.getAllByText("Sign in").at(-1)!);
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
    await fireEvent.press(screen.getAllByText("Sign in").at(-1)!);
    expect(await screen.findByText("Invalid email or password.")).toBeTruthy();
    expect(session.isSignedIn()).toBe(false);
  });
});

describe("Create account", () => {
  it("asks the server for an account with the web's rules", async () => {
    const calls = mockServer({ "POST /api/auth/signup": () => ({ body: { ok: true } }) });
    await render(<SignIn />);
    await fireEvent.press(screen.getByText("Create account"));
    await fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "di@example.com");
    await fireEvent.changeText(screen.getByLabelText("Password"), "long-enough");
    await fireEvent.changeText(screen.getByLabelText("Repeat password"), "different");
    await fireEvent.press(screen.getAllByText("Create account").at(-1)!);
    expect(await screen.findByText("The passwords do not match.")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Repeat password"), "long-enough");
    await fireEvent.press(screen.getAllByText("Create account").at(-1)!);
    expect(await screen.findByText("Check your email")).toBeTruthy();
    const post = calls.find((c) => c.path === "/api/auth/signup");
    expect(JSON.parse(String(post?.init.body))).toEqual({
      email: "di@example.com",
      password: "long-enough",
      passwordConfirm: "long-enough",
    });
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
