/**
 * The web session lives in two httpOnly cookies. A browser keeps them by
 * itself; the app keeps them in its own store and sends them back, which is
 * all the server needs to treat the app like the web app.
 */

/** The cookies the app keeps: the PocketBase JWT and the active tracker. */
export const SESSION_COOKIES = ["pb_auth", "current_tracker_id"] as const;
export type SessionCookie = (typeof SESSION_COOKIES)[number];
export type CookieJar = Partial<Record<SessionCookie, string>>;

/** A cookie's new value, or null when the server deleted it. */
export type CookieChanges = Partial<Record<SessionCookie, string | null>>;

function isSessionCookie(name: string): name is SessionCookie {
  return (SESSION_COOKIES as readonly string[]).includes(name);
}

function isExpired(attributes: string[], now: number): boolean {
  for (const attribute of attributes) {
    const [key = "", value = ""] = attribute.split("=").map((part) => part.trim());
    if (key.toLowerCase() === "max-age" && Number(value) <= 0) return true;
    if (key.toLowerCase() === "expires" && Date.parse(value) <= now) return true;
  }
  return false;
}

/**
 * Reads the session cookies out of a `Set-Cookie` header. React Native joins
 * several of them with `, `, which also appears inside an `Expires` date, so
 * the header is split only where a comma starts a new `name=`.
 */
export function parseSetCookie(header: string | null, now = Date.now()): CookieChanges {
  const changes: CookieChanges = {};
  if (!header) return changes;
  for (const cookie of header.split(/,(?=\s*[\w-]+=)/)) {
    const [pair = "", ...attributes] = cookie.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index).trim();
    if (index < 1 || !isSessionCookie(name)) continue;
    const value = decodeURIComponent(pair.slice(index + 1).trim());
    changes[name] = !value || isExpired(attributes, now) ? null : value;
  }
  return changes;
}

export function applyCookieChanges(jar: CookieJar, changes: CookieChanges): CookieJar {
  const next: CookieJar = { ...jar };
  for (const name of SESSION_COOKIES) {
    const value = changes[name];
    if (value === null) delete next[name];
    else if (value !== undefined) next[name] = value;
  }
  return next;
}

/** The `Cookie` request header for the jar, or null when it is empty. */
export function cookieHeader(jar: CookieJar): string | null {
  const pairs = SESSION_COOKIES.filter((name) => jar[name]).map(
    (name) => `${name}=${encodeURIComponent(jar[name]!)}`,
  );
  return pairs.length ? pairs.join("; ") : null;
}
