import { requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, forbidden, handle, json, notFound } from "@/server/http";
import { invitations } from "@/server/repositories/misc";
import * as trackers from "@/server/repositories/trackers";
import { setTrackerCookie } from "@/server/session";

export const POST = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const id = params.id;
  if (!id) throw badRequest("Invitation id is required");

  const invitation = await invitations.getById(locals.pb, id);
  if (!invitation) throw notFound("Invitation not found");
  if (invitation.invitedEmail !== user.email.toLowerCase()) {
    throw forbidden("That invitation was sent to a different address");
  }
  if (invitation.status !== "pending")
    throw badRequest("That invitation has already been answered");
  if (invitations.isExpired(invitation)) {
    const adminPb = await getAdminPb();
    await invitations.setStatus(adminPb, id, "expired");
    throw badRequest("That invitation has expired");
  }

  // Membership creation is superuser-only, so a member cannot add themselves to
  // a tracker without an invitation.
  const adminPb = await getAdminPb();
  await trackers.addMember(adminPb, invitation.trackerId, user.id, "member");
  await invitations.setStatus(adminPb, id, "accepted");
  setTrackerCookie(cookies, invitation.trackerId);

  return json({ data: { trackerId: invitation.trackerId, trackerName: invitation.trackerName } });
});
