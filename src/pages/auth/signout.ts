import type { APIRoute } from "astro";

import { clearAuthCookie, clearTrackerCookie } from "@/server/session";

/**
 * Clears the session. The PocketBase token is stateless and cannot be revoked
 * server-side, so signing out drops the cookie; the token itself stays valid
 * until it expires. Changing the password rotates the signing key and does
 * invalidate outstanding tokens.
 */
export const POST: APIRoute = async ({ cookies, redirect }) => {
  clearAuthCookie(cookies);
  clearTrackerCookie(cookies);
  return redirect("/", 303);
};

export const GET: APIRoute = (ctx) => POST(ctx);
