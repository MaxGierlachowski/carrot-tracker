import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Support from "~/app/support";
import { mockServer, wrap } from "~/testing";

jest.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const message = (id: number, text: string, isFromTeam: boolean) => ({
  id,
  text,
  isFromTeam,
  author: isFromTeam ? "Max" : null,
  sentAt: "2026-12-22T09:00:00.000Z",
});

it("shows the answers and sends a message", async () => {
  const first = message(1, "Hello, how can I help?", true);
  const calls = mockServer({
    "GET /api/support/messages": () => ({ body: { data: [first] } }),
    "POST /api/support/messages": () => ({
      status: 201,
      body: { data: [first, message(2, "The sync is stuck", false)] },
    }),
  });
  const view = await render(wrap(<Support />));
  expect(await screen.findByText("Hello, how can I help?")).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText("Message"), " The sync is stuck ");
  await fireEvent.press(screen.getByLabelText("Send"));
  expect(await screen.findByText("The sync is stuck")).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText("Message").props.value).toBe(""));
  const sent = calls.find((c) => c.init.method === "POST");
  expect(JSON.parse(String(sent?.init.body))).toEqual({ text: "The sync is stuck" });
  await view.unmount();
});
