import type { UpdateOffer } from "@mxgi/app-kit/updates";
import { act, render } from "@testing-library/react-native";
import { Alert, type AlertButton, AppState } from "react-native";

import { AppUpdates } from "~/components/AppUpdates";
import { Sheet } from "~/components/Sheet";
import { session } from "~/lib/session";

// What an update is and "one question per day" have their tests in app-kit. Here: the moment and
// the dialogs of this app.
let mockSegments = ["(tabs)"];
jest.mock("expo-router", () => ({ useSegments: () => mockSegments }));
// Store builds run the tests with the analytics settings; an open consent question would hold the dialog back.
let mockConsentOpen = false;
jest.mock("~/lib/analytics", () => ({
  ...jest.requireActual("~/lib/analytics"),
  analyticsAvailable: true,
  useAnalytics: () => ({ consent: mockConsentOpen ? null : false }),
}));

type State = { waiting: UpdateOffer | null; asking: UpdateOffer | null };
const mockUpdater = {
  state: { waiting: null, asking: null } as State,
  listeners: new Set<() => void>(),
  set(state: State) {
    this.state = state;
    this.listeners.forEach((listener) => listener());
  },
  check: jest.fn(async () => {}),
  accept: jest.fn(async (_offer: UpdateOffer) => true),
};
jest.mock("~/lib/updates", () => ({
  updater: {
    getState: () => mockUpdater.state,
    subscribe: (listener: () => void) => {
      mockUpdater.listeners.add(listener);
      return () => mockUpdater.listeners.delete(listener);
    },
    check: () => mockUpdater.check(),
    downloaded: async () => {},
    present: async () => mockUpdater.set({ waiting: null, asking: mockUpdater.state.waiting }),
    dismiss: () => mockUpdater.set({ ...mockUpdater.state, asking: null }),
    accept: (offer: UpdateOffer) => mockUpdater.accept(offer),
  },
}));

const page: UpdateOffer = {
  kind: "page",
  source: "appstore",
  key: "appstore:0.2.0",
  version: "0.2.0",
  build: "",
  urls: ["store"],
};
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
  mockConsentOpen = false;
  mockUpdater.set({ waiting: page, asking: null });
  await session.load();
  session.applyCookies({ pb_auth: "token" } as never);
});
afterEach(() => {
  session.signOut();
  jest.useRealTimers();
});

it("offers the update once and opens its page", async () => {
  await render(<AppUpdates />);
  await wait(5000);
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert.mock.lastCall?.[0]).toBe("Update available");
  await press("Update");
  expect(mockUpdater.accept).toHaveBeenCalledWith(page);
});

it('does nothing after "Later"', async () => {
  await render(<AppUpdates />);
  await wait(2000);
  await press("Later");
  expect(mockUpdater.accept).not.toHaveBeenCalled();
});

it("offers the restart after a download from Google Play", async () => {
  const restart: UpdateOffer = { ...page, kind: "restart", source: "play", key: "play:restart" };
  mockUpdater.set({ waiting: restart, asking: null });
  await render(<AppUpdates />);
  await wait(2000);
  expect(alert.mock.lastCall?.[0]).toBe("Update ready");
  await press("Restart");
  expect(mockUpdater.accept).toHaveBeenCalledWith(restart);
});

it("waits for a form to be left", async () => {
  mockSegments = ["add"];
  const view = await render(<AppUpdates />);
  await wait(5000);
  expect(alert).not.toHaveBeenCalled();
  mockSegments = ["(tabs)"];
  await view.rerender(<AppUpdates />);
  await wait(2000);
  expect(alert).toHaveBeenCalledTimes(1);
});

it("waits for the first question about usage data", async () => {
  mockConsentOpen = true;
  const view = await render(<AppUpdates />);
  await wait(5000);
  expect(alert).not.toHaveBeenCalled();
  mockConsentOpen = false;
  await view.rerender(<AppUpdates />);
  await wait(2000);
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
  await wait(2000);
  expect(alert).toHaveBeenCalledTimes(1);
});

it.each([
  ["signed out", () => session.signOut()],
  ["in the demo", () => session.startDemo()],
])("does not even check while %s", async (_, change) => {
  change();
  await render(<AppUpdates />);
  await wait(5000);
  expect(mockUpdater.check).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
});
