/**
 * The signed-in session: which server, and its two cookies. Kept in the
 * device's secure storage so the app stays signed in across restarts.
 */
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

import { demoUser } from "@/lib/demo/session";
import type { AuthUser } from "@/shared/types";

import { applyCookieChanges, type CookieChanges, type CookieJar } from "./cookies";

/** The production server, unless the build or the user picks another. */
export const DEFAULT_SERVER_URL =
  process.env.EXPO_PUBLIC_API_URL ?? "https://carrot-tracker.hosting.home.mxgi.io";

const STORAGE_KEY = "carrot-session";

/** Stands in for the session cookie while the demo runs; no server ever sees it. */
export const DEMO_SESSION = "demo";

export interface SessionState {
  serverUrl: string;
  jar: CookieJar;
  /** Who signed in, for the More screen. */
  user: AuthUser | null;
  /** False until the stored session has been read. */
  isLoaded: boolean;
}

let state: SessionState = { serverUrl: DEFAULT_SERVER_URL, jar: {}, user: null, isLoaded: false };
const listeners = new Set<() => void>();

function update(next: Partial<SessionState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
  if (state.isLoaded) {
    const { serverUrl, jar, user } = state;
    SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify({ serverUrl, jar, user })).catch(() => {});
  }
}

export const session = {
  get: () => state,

  isSignedIn: () => Boolean(state.jar.pb_auth),

  isDemo: () => state.jar.pb_auth === DEMO_SESSION,

  /** Opens the app with sample data. `signOut` ends it. */
  startDemo() {
    update({ jar: { pb_auth: DEMO_SESSION }, user: demoUser });
  },

  async load() {
    try {
      const stored = await SecureStore.getItemAsync(STORAGE_KEY);
      const parsed = stored ? (JSON.parse(stored) as Partial<SessionState>) : {};
      update({
        serverUrl: parsed.serverUrl || DEFAULT_SERVER_URL,
        jar: parsed.jar ?? {},
        user: parsed.user ?? null,
        isLoaded: true,
      });
    } catch {
      update({ isLoaded: true });
    }
  },

  /** `https://host/` -> `https://host`, so paths can be appended. */
  setServerUrl(url: string) {
    update({ serverUrl: url.trim().replace(/\/+$/, "") });
  },

  applyCookies(changes: CookieChanges) {
    if (Object.keys(changes).length) update({ jar: applyCookieChanges(state.jar, changes) });
  },

  setUser(user: AuthUser) {
    update({ user });
  },

  signOut() {
    update({ jar: {}, user: null });
  },

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, session.get);
}
