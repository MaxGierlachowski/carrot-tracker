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
import PocketBase, { type SendOptions } from "pocketbase";

import { env } from "../env";
import { isPbError, isUnauthorized, isUniqueViolation } from "./errors";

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

/** True when PocketBase refused a request the way it does for an outdated superuser token. */
function isSessionRejected(err: unknown): boolean {
  return isUnauthorized(err) || (isPbError(err) && err.status === 400 && !isUniqueViolation(err));
}

async function login(pb: PocketBase): Promise<void> {
  // A client of its own, so this never runs through the retry in createAdminPb.
  const { token, record } = await make()
    .collection("_superusers")
    .authWithPassword(env.POCKETBASE_ADMIN_EMAIL, env.POCKETBASE_ADMIN_PASSWORD);
  pb.authStore.save(token, record);
}

/** A superuser client that signs in again and repeats a request once when its session is rejected. */
function createAdminPb(): PocketBase {
  const pb = make();
  const send = pb.send.bind(pb);
  pb.send = async <T>(path: string, options: SendOptions): Promise<T> => {
    try {
      // The SDK changes the options it is given, so each attempt gets its own copy.
      return await send<T>(path, { ...options });
    } catch (err) {
      if (!isSessionRejected(err)) throw err;
      await login(pb);
      return send<T>(path, { ...options });
    }
  };
  return pb;
}

/**
 * Process-wide superuser client.
 *
 * Every start of the PocketBase container sets the superuser password again,
 * which ends all its sessions although the token has not expired. PocketBase
 * then treats the client as a guest: some requests fail, but lists just come
 * back empty. So the session is checked here, before anyone relies on them;
 * the retry in `createAdminPb` covers a restart while a request is running.
 */
export async function getAdminPb(): Promise<PocketBase> {
  adminPb ??= createAdminPb();
  // authRefresh fails for an outdated or missing token, and `send` then signs in and repeats it.
  await adminPb.collection("_superusers").authRefresh();
  return adminPb;
}

/** How long an impersonation token lives, and how long we reuse it. */
const IMPERSONATION_SECONDS = 60 * 60;
const IMPERSONATION_REUSE_MS = 50 * 60 * 1000;

const userClients = new Map<string, { pb: PocketBase; expires: number }>();

/**
 * A client acting as `userId`, for work that has no browser session behind it:
 * an MCP request authenticated by a personal access token, or a scheduled bank
 * sync. The superuser mints a short-lived token for the user, so the collection
 * rules still apply exactly as they would for that user's own requests -- the
 * alternative, doing the work as superuser, would make every rule moot.
 *
 * Only call this after establishing that the caller is entitled to act as the
 * user (a valid token they created, a bank connection they own).
 */
export async function getPbAsUser(userId: string): Promise<PocketBase> {
  const cached = userClients.get(userId);
  if (cached && cached.expires > Date.now() && cached.pb.authStore.isValid) return cached.pb;

  const admin = await getAdminPb();
  const client = await admin.collection("users").impersonate(userId, IMPERSONATION_SECONDS);
  client.autoCancellation(false);
  userClients.set(userId, { pb: client, expires: Date.now() + IMPERSONATION_REUSE_MS });
  return client;
}

export { isNotFound, isPbError, isRuleDenial, isUnauthorized, isUniqueViolation } from "./errors";

export type { PocketBase };
