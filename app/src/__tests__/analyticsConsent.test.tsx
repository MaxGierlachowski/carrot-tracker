import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";

import { AnalyticsConsent } from "~/components/AnalyticsConsent";
import { getAnalytics, restoreAnalytics } from "~/lib/analytics";

jest.mock("expo-crypto", () => ({ randomUUID: () => "random-id" }));
// A build with an analytics server.
jest.mock("~/lib/analytics", () => ({
  ...jest.requireActual("~/lib/analytics"),
  analyticsAvailable: true,
}));

beforeEach(async () => {
  globalThis.fetch = jest.fn(async () => ({ status: 200 })) as never;
  await SecureStore.deleteItemAsync("carrot-analytics");
  await restoreAnalytics();
});

test.each([
  ["Yes, sure", true],
  ["No, thanks", false],
])('"%s" answers once and the question goes away', async (label, consent) => {
  await render(<AnalyticsConsent />);
  expect(screen.getByText("Help improve Carrot Tracker?")).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByText(label)));
  await waitFor(() => expect(getAnalytics().consent).toBe(consent));
  expect(screen.queryByText(label)).toBeNull();
});
