import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import type { TransactionPage } from "@/lib/transactionQuery";

import Demo from "~/app/demo";
import ImportStatement from "~/app/import";
import SignIn from "~/app/sign-in";
import { api } from "~/lib/api";
import { session } from "~/lib/session";
import { mockServer, wrap } from "~/testing";

let mockParams = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => <MockRedirect href={href} />,
}));
const MockRedirect = ({ href }: { href: string }) => <Text>{`to ${href}`}</Text>;

const transactions = () => api.get<TransactionPage>("/api/transactions");

beforeEach(async () => {
  await session.load();
  session.signOut();
  mockParams = {};
});

describe("Demo", () => {
  it("starts from the sign in screen and asks no server for anything", async () => {
    const calls = mockServer({});
    await render(<SignIn />);
    await fireEvent.press(screen.getByText("Try the demo"));
    expect(session.isDemo()).toBe(true);
    expect((await transactions()).total).toBeGreaterThan(50);
    expect(calls).toHaveLength(0);
  });

  it("starts afresh after it ended", async () => {
    session.startDemo();
    const before = (await transactions()).total;
    await api.post("/api/admin/clear-data", { confirm: "DELETE" });
    expect((await transactions()).total).toBe(0);
    session.signOut();
    expect(session.isSignedIn()).toBe(false);
    session.startDemo();
    expect((await transactions()).total).toBe(before);
  });

  it("opens from a link, on the screen it names", async () => {
    mockParams = { screen: "budgets" };
    await render(<Demo />);
    expect(await screen.findByText("to /budgets")).toBeTruthy();
    expect(session.isDemo()).toBe(true);
  });

  it("leaves someone who is signed in alone", async () => {
    session.applyCookies({ pb_auth: "tok" });
    await render(<Demo />);
    expect(await screen.findByText("to /")).toBeTruthy();
    expect(session.isDemo()).toBe(false);
  });

  it("imports the sample statement without a file", async () => {
    session.startDemo();
    await render(wrap(<ImportStatement />));
    await fireEvent.press(screen.getByText("Use the sample statement"));
    expect(await screen.findByText("Flower Shop Tulip")).toBeTruthy();
    await fireEvent.press(screen.getByText(/^Import \d/));
    await waitFor(() => expect(screen.getByText("Import finished")).toBeTruthy());
  });
});
