import type { APIRoute } from "astro";

import { TRACKER_COOKIE } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, handle, json, readBody } from "@/server/http";
import * as trackers from "@/server/repositories/trackers";
import { setAuthCookie, setTrackerCookie, toAuthUser } from "@/server/session";
import { loginBody } from "@/shared/schemas";

/**
 * Signs the user in and establishes the session.
 *
 * Signing in here rather than in the browser means the token is written
 * straight into an httpOnly cookie and is never exposed to page scripts.
 */
export const POST: APIRoute = handle(async ({ request, locals, cookies }) => {
  const { email, password, returnTo } = await readBody(request, loginBody);

  // A fresh client: `locals.pb` may already carry a stale session.
  const pb = (await import("@/server/db/pb")).createUserPb();

  let authed;
  try {
    authed = await pb.collection("users").authWithPassword(email, password);
  } catch (err) {
    const status = (err as { status?: number }).status;
    // The collection's auth rule requires a verified address, which comes back
    // as a 403 rather than a credential failure.
    if (status === 403) {
      throw badRequest(
        "Please confirm your email address first. Check your inbox for the verification link.",
        "email_unverified",
      );
    }
    // Anything else is reported identically so the response cannot be used to
    // discover which addresses have accounts.
    throw badRequest("Invalid email or password.", "invalid_credentials");
  }

  const user = toAuthUser(authed.record);
  setAuthCookie(cookies, authed.token);

  // A brand new account has no tracker: create one with its owner membership
  // and starting categories so the dashboard has something to show.
  const adminPb = await getAdminPb();
  const tracker = await trackers.ensureDefaultTracker(adminPb, user.id);

  const current = cookies.get(TRACKER_COOKIE)?.value;
  if (!current || !(await trackers.getMembership(adminPb, current, user.id))) {
    setTrackerCookie(cookies, tracker.id);
  }

  void locals;
  return json({ user, redirectTo: returnTo ?? "/dashboard" });
});
