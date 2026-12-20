import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { SelectionBar } from "~/components/SelectionBar";
import { session } from "~/lib/session";
import { mockServer, wrap } from "~/testing";

jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() } }));

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com");
  session.applyCookies({ pb_auth: "tok" });
});

describe("Select mode", () => {
  it("sets one category on every selected booking", async () => {
    const calls = mockServer({
      "GET /api/categories": () => ({
        body: { data: [{ id: "c1", name: "gifts", type: "expense", emoji: "🎁" }] },
      }),
      "GET /api/accounts": () => ({ body: [] }),
      "GET /api/trips": () => ({ body: [] }),
      "GET /api/trips/totals": () => ({ body: [] }),
      "POST /api/transactions/bulk": () => ({ body: { data: { affected: 2 } } }),
    });
    const onDone = jest.fn();
    await render(wrap(<SelectionBar ids={["t1", "t2"]} onDone={onDone} />));
    expect(screen.getByText("2 selected")).toBeTruthy();
    await fireEvent.press(screen.getByText("Set category"));
    await fireEvent.press(await screen.findByText("🎁 gifts"));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const post = calls.find((c) => c.path === "/api/transactions/bulk");
    expect(JSON.parse(String(post?.init.body))).toEqual({
      action: "setCategory",
      ids: ["t1", "t2"],
      value: "gifts",
    });
  });
});
