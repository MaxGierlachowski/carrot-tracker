import type { UpdateProgress } from "@mxgi/app-kit/updates";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { UpdateBanner } from "~/components/UpdateBanner";

// The banner of this app. When which progress comes has its tests in app-kit.
const mockUpdater = {
  progress: null as UpdateProgress | null,
  listeners: new Set<() => void>(),
  set(progress: UpdateProgress | null) {
    this.progress = progress;
    this.listeners.forEach((listener) => listener());
  },
  proceed: jest.fn(async () => {}),
  close: jest.fn(),
};
jest.mock("~/lib/updates", () => ({
  updater: {
    getProgress: () => mockUpdater.progress,
    subscribe: (listener: () => void) => {
      mockUpdater.listeners.add(listener);
      return () => mockUpdater.listeners.delete(listener);
    },
    proceed: () => mockUpdater.proceed(),
    close: () => mockUpdater.close(),
  },
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockUpdater.progress = null;
});

it("shows the download, then installs with one tap", async () => {
  await render(<UpdateBanner />);
  expect(screen.toJSON()).toBeNull();
  await act(() => mockUpdater.set({ phase: "downloading", percent: 42 }));
  expect(screen.getByText(/42/)).toBeTruthy();
  expect(screen.queryByText("Install")).toBeNull();
  await act(() => mockUpdater.set({ phase: "ready", percent: 100 }));
  await fireEvent.press(screen.getByText("Install"));
  expect(mockUpdater.proceed).toHaveBeenCalledTimes(1);
});

it("a failed update can be tried again or put away", async () => {
  mockUpdater.progress = { phase: "failed", percent: null };
  await render(<UpdateBanner />);
  await fireEvent.press(screen.getByText("Try again"));
  expect(mockUpdater.proceed).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByLabelText("Close"));
  expect(mockUpdater.close).toHaveBeenCalledTimes(1);
});
