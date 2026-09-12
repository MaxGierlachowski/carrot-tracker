import { requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, forbidden, handle, json, notFound } from "@/server/http";
import { invitations } from "@/server/repositories/misc";
import * as trackers from "@/server/repositories/trackers";

export const GET = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = params.id;
  if (!trackerId) throw badRequest("Tracker id is required");

  const membership = await requireMembership(locals.pb, trackerId, user.id);

  // Emails come from the superuser client: the `users` view rule deliberately
  // hides one user from another, so an expand would return nothing.
  const adminPb = await getAdminPb();
  const members = await trackers.listMembers(adminPb, trackerId);

  const pending =
    membership.role === "owner" && url.searchParams.get("includeInvitations") !== "false"
      ? await invitations.listForTracker(locals.pb, trackerId)
      : [];

  return json({ data: { members, invitations: pending, isOwner: membership.role === "owner" } });
});

export const DELETE = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = params.id;
  const targetUserId = url.searchParams.get("userId");
  if (!trackerId || !targetUserId) throw badRequest("Tracker id and userId are required");

  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const adminPb = await getAdminPb();
  const target = await trackers.getMembership(adminPb, trackerId, targetUserId);
  if (!target) throw notFound("That person is not a member of this tracker");
  // The owner cannot be removed, which also stops a tracker being orphaned.
  if (target.role === "owner") throw forbidden("The tracker owner cannot be removed");

  await trackers.removeMember(adminPb, target.id);
  return json({ success: true });
});
