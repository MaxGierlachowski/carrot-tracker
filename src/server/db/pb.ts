/**
 * PocketBase client factories.
 *
 * Two kinds of client exist, and the distinction is the whole authorization
 * story:
 *
 * - `createUserPb(token)` acts *as the signed-in user*. Collection API rules
 *   apply, so a bug in a route cannot read another tracker's data. Every
 *   request gets its own instance because the SDK keeps auth state on the
 *   client object; sharing one across requests would leak sessions.
 *
 * - `getAdminPb()` acts as a superuser and bypasses every rule. It exists for
 *   the handful of operations the rules deliberately forbid to users: tracker
 *   bootstrap, invitation accept, reading `tracker_settings.ai_api_key`,
 *   writing `merchants` and `categorization_log`. Never put it in `locals`,
 *   and never hand it a value that came from a request without checking
 *   membership first.
 */
import PocketBase from "pocketbase";

import { env } from "../env";
import { isUnauthorized } from "./errors";

/**
 * The SDK auto-cancels a pending request when an identical one starts, which is
 * meant for a browser re-rendering. On the server it aborts legitimate
 * concurrent work (the `Promise.all` fan-outs in the statistics routes), so it
 * is off on every client we create.
 */
function make(): PocketBase {
  const pb = new PocketBase(env.POCKETBASE_URL);
  pb.autoCancellation(false);
  return pb;
}

/** A per-request client, authenticated as the user when a token is supplied. */
export function createUserPb(token?: string): PocketBase {
  const pb = make();
  if (token) pb.authStore.save(token, null);
  return pb;
}

let adminPb: PocketBase | null = null;

/**
 * Process-wide superuser client. The token is long-lived, so it is cached and
 * re-authenticated only when it expires or is rejected.
 */
export async function getAdminPb(): Promise<PocketBase> {
  if (adminPb?.authStore.isValid) return adminPb;

  const pb = adminPb ?? make();
  await pb
    .collection("_superusers")
    .authWithPassword(env.POCKETBASE_ADMIN_EMAIL, env.POCKETBASE_ADMIN_PASSWORD);
  adminPb = pb;
  return pb;
}

/**
 * Runs `fn` with the superuser client, re-authenticating once if the cached
 * token turns out to be stale (for example after the PocketBase container was
 * restarted with a rotated password).
 */
export async function withAdminPb<T>(fn: (pb: PocketBase) => Promise<T>): Promise<T> {
  try {
    return await fn(await getAdminPb());
  } catch (err) {
    if (!isUnauthorized(err)) throw err;
    adminPb = null;
    return fn(await getAdminPb());
  }
}

export { isNotFound, isPbError, isRuleDenial, isUnauthorized, isUniqueViolation } from "./errors";

export type { PocketBase };
