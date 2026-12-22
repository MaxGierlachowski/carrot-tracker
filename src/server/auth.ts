/**
 * Request-scoped auth helpers: who is calling, which tracker they are acting
 * in, and whether they are allowed to. Replaces the auth check, cookie parse
 * and membership query that were re-implemented inline in every API route.
 */
import type { AstroCookies } from "astro";
import type PocketBase from "pocketbase";

import type { AuthUser, TrackerRole } from "@/shared/types";

import { isNotFound } from "./db/errors";
import { f } from "./db/filter";
import { badRequest, forbidden, unauthorized } from "./http";

/** Session cookie. Holds the PocketBase JWT and nothing else. */
export const AUTH_COOKIE = "pb_auth";

/** Which tracker the user is currently acting in. */
export const TRACKER_COOKIE = "current_tracker_id";

/** PocketBase record ids are exactly 15 lowercase alphanumerics. */
const RECORD_ID = /^[a-z0-9]{15}$/;

export function isRecordId(value: unknown): value is string {
  return typeof value === "string" && RECORD_ID.test(value);
}

/**
 * What the middleware puts on every request.
 *
 * Declared here rather than read off `App.Locals` so this layer stands on its
 * own; `App.Locals` is an alias for it.
 */
export interface ServerLocals {
  /** PocketBase client acting as the signed-in user, or anonymous. */
  pb: PocketBase;
  user: AuthUser | null;
  /** Set while a signed-out visitor looks around the demo. */
  demoId?: string;
}

/** The signed-in user, or a 401. Middleware has already validated the token. */
export function requireUser(locals: ServerLocals): AuthUser {
  if (!locals.user) throw unauthorized();
  return locals.user;
}

/**
 * The active tracker id from its cookie, or a 400.
 *
 * The value is validated rather than trusted: it is attacker-controllable, and
 * feeding a malformed id into a filter string would at best produce confusing
 * errors. Being a *member* of it is a separate check -- see `requireMembership`.
 */
export function getTrackerId(cookies: AstroCookies): string {
  const raw = cookies.get(TRACKER_COOKIE)?.value;
  if (!raw) throw badRequest("No tracker selected", "no_tracker");
  if (!isRecordId(raw)) throw badRequest("Invalid tracker selection", "no_tracker");
  return raw;
}

export interface Membership {
  id: string;
  tracker: string;
  user: string;
  role: TrackerRole;
}

/**
 * Confirms the user belongs to the tracker, and optionally that they own it.
 *
 * PocketBase rules already scope every query to the caller's trackers, so this
 * is defence in depth. It earns its place by turning a silent empty result into
 * an explicit 403, which is what the UI expects, and by gating the operations
 * that run through the superuser client and therefore bypass the rules.
 */
export async function requireMembership(
  pb: PocketBase,
  trackerId: string,
  userId: string,
  opts: { owner?: boolean } = {},
): Promise<Membership> {
  if (!isRecordId(trackerId)) throw forbidden();

  let membership: Membership;
  try {
    membership = await pb
      .collection("tracker_memberships")
      .getFirstListItem<Membership>(
        f("tracker = {:tracker} && user = {:user}", { tracker: trackerId, user: userId }),
        { fields: "id,tracker,user,role" },
      );
  } catch (err) {
    // Only a miss means "not a member"; an outage must not read as a 403.
    if (!isNotFound(err)) throw err;
    throw forbidden("You do not have access to this tracker");
  }

  if (opts.owner && membership.role !== "owner") {
    throw forbidden("Only the tracker owner can do this");
  }
  return membership;
}

/** What `requireTracker` establishes about a request. */
export interface TrackerScope {
  user: AuthUser;
  trackerId: string;
  membership: Membership;
}

/**
 * The common preamble of a tracker-scoped route in one call: a signed-in user,
 * the active tracker from its cookie, and their membership of it.
 */
export async function requireTracker(
  locals: ServerLocals,
  cookies: AstroCookies,
  opts: { owner?: boolean } = {},
): Promise<TrackerScope> {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  const membership = await requireMembership(locals.pb, trackerId, user.id, opts);
  return { user, trackerId, membership };
}
