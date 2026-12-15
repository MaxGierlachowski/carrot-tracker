import { requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { forbidden, found, handle, json, parse } from "@/server/http";
import * as invitations from "@/server/repositories/invitations";
import * as trackers from "@/server/repositories/trackers";
import { membersQuery, recordId, removeMemberQuery } from "@/shared/schemas";

export const GET = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = parse(recordId, params.id);
  const q = parse(membersQuery, Object.fromEntries(url.searchParams));

  const membership = await requireMembership(locals.pb, trackerId, user.id);
  const isOwner = membership.role === "owner";

  // Emails come from the superuser client: the `users` view rule deliberately
  // hides one user from another, so an expand would return nothing.
  const adminPb = await getAdminPb();
  const members = await trackers.listMembers(adminPb, trackerId);
  const pending =
    isOwner && q.includeInvitations ? await invitations.listForTracker(locals.pb, trackerId) : [];

  return json({ data: { members, invitations: pending, isOwner } });
});

export const DELETE = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = parse(recordId, params.id);
  const { userId } = parse(removeMemberQuery, Object.fromEntries(url.searchParams));

  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const adminPb = await getAdminPb();
  const target = found(
    await trackers.getMembership(adminPb, trackerId, userId),
    "That person is not a member of this tracker",
  );
  // The owner cannot be removed, which also stops a tracker being orphaned.
  if (target.role === "owner") throw forbidden("The tracker owner cannot be removed");

  await trackers.removeMember(adminPb, target.id);
  return json({ success: true });
});
