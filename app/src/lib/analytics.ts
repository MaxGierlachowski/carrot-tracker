/**
 * Product analytics through the shared OpenPanel (docs/analytics.md lists every event). Opt-in:
 * nothing leaves the phone before the user agrees, and a "no" drops what was collected. Off in
 * builds without EXPO_PUBLIC_ANALYTICS_URL and EXPO_PUBLIC_ANALYTICS_SECRET (development, tests,
 * web, self-built apps) and while the demo runs, which promises that nothing leaves the device.
 *
 * Never track money: no amounts, balances, budgets, categories, descriptions, merchants, banks,
 * account or trip names, server addresses or any other text people type.
 */
import * as Application from "expo-application";
import { randomUUID } from "expo-crypto";
import * as Device from "expo-device";
import { getLocales } from "expo-localization";
import * as SecureStore from "expo-secure-store";
import { useSegments } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";

import { session } from "./session";

const API = process.env.EXPO_PUBLIC_ANALYTICS_URL;
/** The "App" client's secret. It may only send events; release workflows pass it at build time. */
const SECRET = process.env.EXPO_PUBLIC_ANALYTICS_SECRET;
/** The "App" client of the Carrot Tracker project in the shared OpenPanel: public. */
const CLIENT_ID = "c414c67c-4605-4cc0-9946-67139782bb74";
const STORAGE_KEY = "carrot-analytics";
const MAX_QUEUE = 300;

export const analyticsAvailable = Boolean(API && SECRET);

export type AnalyticsProps = Record<string, string | number | boolean | undefined>;
interface AnalyticsEvent {
  name: string;
  properties: AnalyticsProps;
}

export interface AnalyticsState {
  /** Null until the user decides. */
  consent: boolean | null;
  /** Random, only while the user agrees, never the account id. */
  id: string | null;
  /** False until the stored answer has been read. */
  isLoaded: boolean;
}

let state: AnalyticsState = { consent: null, id: null, isLoaded: false };
/** Not sent yet. Kept in memory only, so an answer that never comes loses it with the app. */
let queue: AnalyticsEvent[] = [];
const listeners = new Set<() => void>();

function update(next: Partial<AnalyticsState>) {
  state = { ...state, ...next };
  if (state.consent === false) queue = [];
  listeners.forEach((listener) => listener());
}

function save() {
  const { consent, id } = state;
  SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify({ consent, id })).catch(() => {});
}

export const getAnalytics = () => state;

/** Reads the stored answer; events tracked before it wait for it. */
export async function restoreAnalytics() {
  try {
    const stored = await SecureStore.getItemAsync(STORAGE_KEY);
    const parsed = stored ? (JSON.parse(stored) as Partial<AnalyticsState>) : {};
    const consent = typeof parsed.consent === "boolean" ? parsed.consent : null;
    update({ consent, id: consent && parsed.id ? parsed.id : null, isLoaded: true });
  } catch {
    update({ isLoaded: true });
  }
  void flushAnalytics();
}

/** Yes starts sending under a new random id; no drops the queue and the id. */
export function setAnalyticsConsent(consent: boolean) {
  if (consent === state.consent) return;
  update(consent ? { consent, id: randomUUID() } : { consent, id: null });
  save();
  void flushAnalytics();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAnalytics(): AnalyticsState {
  return useSyncExternalStore(subscribe, getAnalytics);
}

const device: AnalyticsProps = {
  release: `${Application.nativeApplicationVersion} (${Application.nativeBuildVersion})`,
  country: getLocales()[0]?.regionCode ?? undefined,
  __os: { ios: "iOS", android: "Android" }[Platform.OS as string],
  __osVersion: Device.osVersion ?? undefined,
  __brand: Device.brand ?? undefined,
  __model: Device.modelName ?? undefined,
  // OpenPanel would look up the city of the sender's address; the country setting above is enough.
  __ip: "127.0.0.1",
};
/** OpenPanel takes senders without an operating system for servers. */
const userAgent =
  Platform.OS === "ios"
    ? `carrot-tracker (iPhone; CPU iPhone OS ${Device.osVersion?.replaceAll(".", "_")} like Mac OS X)`
    : `carrot-tracker (Linux; Android ${Device.osVersion})`;

/** Records an event and sends it as soon as the user agreed and the phone is online. */
export function track(name: string, properties: AnalyticsProps = {}) {
  if (!analyticsAvailable || state.consent === false || session.isDemo()) return;
  const event = {
    name,
    properties: { ...device, ...properties, __timestamp: new Date().toISOString() },
  };
  queue = [...queue, event].slice(-MAX_QUEUE);
  void flushAnalytics();
}

async function send({ name, properties }: AnalyticsEvent, id: string) {
  const response = await fetch(`${API}/track`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "openpanel-client-id": CLIENT_ID,
      "openpanel-client-secret": SECRET ?? "",
      "user-agent": userAgent,
    },
    body: JSON.stringify({
      type: "track",
      payload: { name, profileId: id, properties: { ...properties, __deviceId: id } },
    }),
  });
  if (response.status === 429 || response.status >= 500) {
    throw new Error(`Analytics answered ${response.status}`);
  }
}

let isFlushing = false;

/** Sends the queue in order. Whatever fails stays for the next event or the next return to the app. */
export async function flushAnalytics() {
  if (isFlushing) return;
  isFlushing = true;
  try {
    while (state.consent && state.id && queue[0]) {
      const event = queue[0];
      await send(event, state.id);
      queue = queue.filter((e) => e !== event);
    }
  } catch {
    // Offline or the server is down.
  } finally {
    isFlushing = false;
  }
}

/** Coming back sooner than this (the bank's page, a glance elsewhere) is the same visit. */
const NEW_VISIT_MS = 5 * 60_000;

const appOpened = () => track("app_opened", { signed_in: session.isSignedIn() });

/**
 * Started once the session is loaded: the first start, app opens, and a retry of unsent events
 * on every return.
 */
export function startAnalytics(): () => void {
  let isStopped = false;
  void restoreAnalytics().then(() => {
    if (isStopped) return;
    // Undecided and signed out is a new install; after an update people are signed in already.
    if (state.consent === null && !session.isSignedIn()) track("app_installed");
    appOpened();
  });
  let leftAt = 0;
  const subscription = AppState.addEventListener("change", (appState) => {
    if (appState === "background") leftAt = Date.now();
    if (appState !== "active" || !leftAt) return;
    if (Date.now() - leftAt > NEW_VISIT_MS) appOpened();
    leftAt = 0;
    void flushAnalytics();
  });
  return () => {
    isStopped = true;
    subscription.remove();
  };
}

/** Tracks every screen by its route pattern ("/budgets/[id]"), so no ids or names are sent. */
export function useScreenViews() {
  const segments = useSegments() as string[];
  const path = `/${segments.filter((s) => !s.startsWith("(")).join("/")}`;
  useEffect(() => track("screen_view", { __path: path }), [path]);
}

/** The events not sent yet, for the tests. */
export const pendingAnalytics = () => queue;
