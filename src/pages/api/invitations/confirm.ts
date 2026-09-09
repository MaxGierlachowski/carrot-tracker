import type { APIRoute } from "astro";

import { getAdminPb } from "@/server/db/pb";
import { invitations } from "@/server/repositories/misc";
import * as trackers from "@/server/repositories/trackers";
import { setTrackerCookie } from "@/server/session";

/**
 * Target of the link in an invitation email.
 *
 * Reached by a person clicking through from their inbox, so every outcome is a
 * redirect to a readable page rather than a JSON error. A signed-out visitor is
 * sent to sign in first and returned here afterwards, which the middleware
 * arranges by not answering this path with a 401.
 */
const result = (status: string, extra: Record<string, string> = {}) => {
  const params = new URLSearchParams({ status, ...extra });
  return `/invitations/result?${params.toString()}`;
};

export const GET: APIRoute = async ({ url, locals, cookies, redirect }) => {
  const token = url.searchParams.get("token");
  if (!token) return redirect(result("invalid"));

  if (!locals.user) {
    const returnTo = encodeURIComponent(`/api/invitations/confirm?token=${token}`);
    return redirect(`/?returnTo=${returnTo}`);
  }

  // The token is looked up as superuser: the recipient is not a member yet, so
  // the collection rules would not let them read their own invitation by token.
  const adminPb = await getAdminPb();
  const invitation = await invitations.findByToken(adminPb, token);
  if (!invitation) return redirect(result("invalid"));

  if (invitation.invitedEmail !== locals.user.email.toLowerCase()) {
    return redirect(result("wrong_account", { email: invitation.invitedEmail }));
  }

  if (invitation.status === "accepted") {
    setTrackerCookie(cookies, invitation.trackerId);
    return redirect(result("already_member", { tracker: invitation.trackerName }));
  }
  if (invitation.status !== "pending") return redirect(result("invalid"));
  if (invitations.isExpired(invitation)) {
    await invitations.setStatus(adminPb, invitation.id, "expired");
    return redirect(result("expired"));
  }

  await trackers.addMember(adminPb, invitation.trackerId, locals.user.id, "member");
  await invitations.setStatus(adminPb, invitation.id, "accepted");
  setTrackerCookie(cookies, invitation.trackerId);

  return redirect(result("accepted", { tracker: invitation.trackerName }));
};
