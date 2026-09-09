import { requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { setTrackerCookie } from "@/server/session";

/** Changes which tracker the session is acting in. */
export const POST = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = params.id;
  if (!trackerId) throw badRequest("Tracker id is required");

  // Membership is checked before the cookie is written, so switching cannot be
  // used to point the session at a tracker the user has no access to.
  await requireMembership(locals.pb, trackerId, user.id);
  setTrackerCookie(cookies, trackerId);
  return json({ success: true, trackerId });
});
