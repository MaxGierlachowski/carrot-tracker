/**
 * Session cookie handling.
 *
 * The cookie holds the PocketBase JWT and nothing else. It is httpOnly, so no
 * script on the page can read it; the browser never holds a token and never
 * talks to PocketBase directly.
 */
import type { AstroCookies } from "astro";

import type { AuthUser } from "@/shared/types";

import { AUTH_COOKIE, TRACKER_COOKIE } from "./auth";

/** Falls back to a week, matching the collection's token duration. */
const DEFAULT_MAX_AGE = 60 * 60 * 24 * 7;

const isProd = import.meta.env.PROD || process.env.NODE_ENV === "production";

/** Seconds until the JWT's own expiry, so the cookie and token die together. */
function maxAgeFromToken(token: string): number {
  try {
    const payload = JSON.parse(atob(token.split(".")[1] ?? "")) as { exp?: number };
    if (!payload.exp) return DEFAULT_MAX_AGE;
    const seconds = payload.exp - Math.floor(Date.now() / 1000);
    return seconds > 0 ? seconds : DEFAULT_MAX_AGE;
  } catch {
    return DEFAULT_MAX_AGE;
  }
}

export function setAuthCookie(cookies: AstroCookies, token: string): void {
  cookies.set(AUTH_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: isProd,
    // `lax` rather than `strict`: an emailed verification or invitation link is
    // a cross-site navigation and must arrive already signed in.
    sameSite: "lax",
    maxAge: maxAgeFromToken(token),
  });
}

export function clearAuthCookie(cookies: AstroCookies): void {
  cookies.delete(AUTH_COOKIE, { path: "/" });
}

export function setTrackerCookie(cookies: AstroCookies, trackerId: string): void {
  cookies.set(TRACKER_COOKIE, trackerId, {
    path: "/",
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export function clearTrackerCookie(cookies: AstroCookies): void {
  cookies.delete(TRACKER_COOKIE, { path: "/" });
}

/**
 * PocketBase auth record to the shape the app passes around.
 *
 * Typed loosely because the SDK returns an untyped `RecordModel`; the fields
 * read here are guaranteed by the `users` collection schema.
 */
export function toAuthUser(record: Record<string, unknown>): AuthUser {
  return {
    id: String(record.id ?? ""),
    email: String(record.email ?? ""),
    name: (record.name as string) || null,
    verified: Boolean(record.verified),
  };
}
