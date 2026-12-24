import { act, render } from "@testing-library/react-native";
import { Alert, type AlertButton, AppState, Keyboard } from "react-native";

import { AppUpdates } from "~/components/AppUpdates";
import { Sheet } from "~/components/Sheet";
import { session } from "~/lib/session";
import * as updates from "~/lib/updates";

let mockSegments = ["(tabs)"];
jest.mock("expo-router", () => ({ useSegments: () => mockSegments }));
jest.mock("~/lib/updates");

const lib = jest.mocked(updates);
const page = { kind: "page", id: "0.2.0", url: "store" } as const;
const alert = jest.spyOn(Alert, "alert");

const wait = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const press = (label: string) =>
  act(async () => {
    const buttons = alert.mock.lastCall?.[2] as AlertButton[];
    buttons.find((button) => button.text === label)?.onPress?.();
  });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  alert.mockImplementation(() => {});
  AppState.currentState = "active";
  mockSegments = ["(tabs)"];
  lib.findUpdate.mockResolvedValue(page);
  lib.onPlayDownload.mockReturnValue(() => {});
  await session.load();
  session.applyCookies({ pb_auth: "token" } as never);
});
afterEach(() => {
  session.signOut();
  jest.useRealTimers();
});

it("offers the update and opens its page", async () => {
  await render(<AppUpdates />);
  await wait(1500);
  expect(alert.mock.lastCall?.[0]).toBe("Update available");
  expect(lib.rememberAsked).toHaveBeenCalledWith(page);
  await press("Update");
  expect(lib.openUpdatePage).toHaveBeenCalledWith(page);
});

it('does nothing after "Later"', async () => {
  await render(<AppUpdates />);
  await wait(1500);
  await press("Later");
  expect(lib.openUpdatePage).not.toHaveBeenCalled();
});

it("waits for a form to be left", async () => {
  mockSegments = ["add"];
  const view = await render(<AppUpdates />);
  await wait(5000);
  expect(alert).not.toHaveBeenCalled();
  mockSegments = ["(tabs)"];
  await view.rerender(<AppUpdates />);
  await wait(1500);
  expect(alert).toHaveBeenCalledTimes(1);
});

it("waits for an open sheet", async () => {
  const both = (isOpen: boolean) => (
    <>
      <Sheet title="Filter" isOpen={isOpen} onClose={() => {}}>
        {null}
      </Sheet>
      <AppUpdates />
    </>
  );
  const view = await render(both(true));
  await wait(5000);
  expect(alert).not.toHaveBeenCalled();
  await view.rerender(both(false));
  await wait(1500);
  expect(alert).toHaveBeenCalledTimes(1);
});

it("waits for the keyboard to close", async () => {
  const handlers: Record<string, () => void> = {};
  jest.spyOn(Keyboard, "addListener").mockImplementation(((event: string, run: () => void) => {
    handlers[event] = run;
    return { remove: () => {} };
  }) as never);
  await render(<AppUpdates />);
  await act(async () => handlers.keyboardDidShow?.());
  await wait(5000);
  expect(alert).not.toHaveBeenCalled();
  await act(async () => handlers.keyboardDidHide?.());
  await wait(1500);
  expect(alert).toHaveBeenCalledTimes(1);
});

it.each([
  ["signed out", () => session.signOut()],
  ["in the demo", () => session.startDemo()],
])("does not even check while %s", async (_, change) => {
  change();
  await render(<AppUpdates />);
  await wait(5000);
  expect(lib.findUpdate).not.toHaveBeenCalled();
});

it("leaves the question to Google on Google Play, then offers the restart", async () => {
  lib.findUpdate.mockResolvedValue({ kind: "play", id: "6", url: "play" });
  lib.startPlayUpdate.mockResolvedValue(true);
  let downloaded = () => {};
  lib.onPlayDownload.mockImplementation((listener) => {
    downloaded = listener;
    return () => {};
  });
  await render(<AppUpdates />);
  await wait(1500);
  expect(lib.startPlayUpdate).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();

  await act(async () => downloaded());
  await wait(1500);
  expect(alert.mock.lastCall?.[0]).toBe("Update ready");
  await press("Restart");
  expect(lib.restartToUpdate).toHaveBeenCalled();
});

it("offers the store page when Google's dialog does not open", async () => {
  lib.findUpdate.mockResolvedValue({ kind: "play", id: "6", url: "play" });
  lib.startPlayUpdate.mockResolvedValue(false);
  await render(<AppUpdates />);
  await wait(1500);
  expect(alert.mock.lastCall?.[0]).toBe("Update available");
});

it("looks again on return to the app, but not every time", async () => {
  lib.findUpdate.mockResolvedValue(null);
  let onChange: (state: "active") => void = () => {};
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    onChange = listener as typeof onChange;
    return { remove: () => {} } as never;
  });
  await render(<AppUpdates />);
  await act(async () => onChange("active"));
  expect(lib.findUpdate).toHaveBeenCalledTimes(1);
  await wait(16 * 60_000);
  await act(async () => onChange("active"));
  expect(lib.findUpdate).toHaveBeenCalledTimes(2);
});
