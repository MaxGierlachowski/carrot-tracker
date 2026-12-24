/**
 * Product analytics through the shared OpenPanel (docs/analytics.md lists every event). Opt-in:
 * nothing leaves the phone before the user agrees, and a "no" drops what was collected. Off in
 * builds without EXPO_PUBLIC_ANALYTICS_URL and EXPO_PUBLIC_ANALYTICS_SECRET (development, tests,
 * web, self-built apps) and while the demo runs, which promises that nothing leaves the device.
 *
 * Never track money: no amounts, balances, budgets, categories, descriptions, merchants, banks,
 * account or trip names, server addresses or any other text people type.
 */
import { createAnalytics, describeDevice } from "@mxgi/app-kit/analytics";
import { useAnalyticsState, watchVisits } from "@mxgi/app-kit/native";
import * as Application from "expo-application";
import * as Device from "expo-device";
import { getLocales } from "expo-localization";
import { Platform } from "react-native";

import { secureStorage } from "./secureStorage";
import { session } from "./session";

/** The "App" client's secret. It may only send events; release workflows pass it at build time. */
const SECRET = process.env.EXPO_PUBLIC_ANALYTICS_SECRET;

export const analytics = createAnalytics({
  url: process.env.EXPO_PUBLIC_ANALYTICS_URL,
  /** The "App" client of the Carrot Tracker project in the shared OpenPanel: public. */
  clientId: "c414c67c-4605-4cc0-9946-67139782bb74",
  secret: SECRET,
  enabled: Boolean(SECRET),
  storage: secureStorage,
  storageKey: "carrot-analytics",
  // Secure storage only takes small values.
  persistQueue: false,
  muted: () => session.isDemo(),
  ...describeDevice({
    app: "carrot-tracker",
    release: `${Application.nativeApplicationVersion} (${Application.nativeBuildVersion})`,
    country: getLocales()[0]?.regionCode,
    os: Platform.OS === "ios" ? "ios" : "android",
    osVersion: Device.osVersion,
    brand: Device.brand,
    model: Device.modelName,
  }),
});

export const { available: analyticsAvailable, track } = analytics;
export const setAnalyticsConsent = (consent: boolean) => void analytics.setConsent(consent);
export const useAnalytics = () => useAnalyticsState(analytics);

/**
 * Started once the session is loaded: the first start, app opens, and a retry of unsent events
 * on every return.
 */
export function startAnalytics(): () => void {
  let isStopped = false;
  let stop: (() => void) | undefined;
  void analytics.ready.then(() => {
    if (isStopped) return;
    // Undecided and signed out is a new install; after an update people are signed in already.
    if (analytics.getState().consent === null && !session.isSignedIn()) track("app_installed");
    stop = watchVisits({
      opened: () => track("app_opened", { signed_in: session.isSignedIn() }),
      returned: () => void analytics.flush(),
    });
  });
  return () => {
    isStopped = true;
    stop?.();
  };
}
