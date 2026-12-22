/**
 * The app's client for the server's /api routes: the web app's own client,
 * pointed at the configured server and carrying the session cookies.
 */
import { createApiClient } from "@/lib/api-client";
import { createDemoFetch } from "@/lib/demo";
import type { DemoState } from "@/lib/demo/seed";
import { getLanguage } from "@/lib/i18n";

import { cookieHeader, parseSetCookie } from "./cookies";
import { session } from "./session";

// The demo's data, gone when the demo ends or the app restarts.
let demoState: DemoState | null = null;
const demoFetch = createDemoFetch({
  read: () => demoState,
  write: (state) => (demoState = state),
});
session.subscribe(() => {
  if (!session.isDemo()) demoState = null;
});

export const api = createApiClient({
  fetch: (url, init) => (session.isDemo() ? demoFetch(url, init) : fetch(url, init)),
  baseUrl: () => session.get().serverUrl,
  // The app keeps its cookies itself; the platform's cookie store stays out of it.
  credentials: "omit",
  headers: () => {
    const cookie = cookieHeader(session.get().jar);
    // Astro checks the Origin of form and body-less requests (DELETE) against its host.
    return {
      Origin: session.get().serverUrl,
      "Accept-Language": getLanguage(),
      ...(cookie ? { Cookie: cookie } : {}),
    };
  },
  onResponse: (response) => {
    session.applyCookies(parseSetCookie(response.headers.get("set-cookie")));
    // The token expired or the account is gone: back to sign in.
    if (response.status === 401 && session.isSignedIn()) session.signOut();
  },
});
