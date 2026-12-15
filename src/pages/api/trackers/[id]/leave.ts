import { requireMembership, requireUser, TRACKER_COOKIE } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, handle, json, parse } from "@/server/http";
import * as trackers from "@/server/repositories/trackers";
import { clearTrackerCookie, setTrackerCookie } from "@/server/session";
import { recordId } from "@/shared/schemas";

/**
 * Leaves a tracker. For members only: the owner cannot leave, since that
 * would orphan the tracker and its data (with other members, there would be
 * no one left to manage it; alone, no one at all to reach it).
 *
 * Answers the tracker the session now acts in, if the user has one left.
 */
export const POST = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = parse(recordId, params.id);
  const membership = await requireMembership(locals.pb, trackerId, user.id);

  if (membership.role === "owner") {
    const adminPb = await getAdminPb();
    const others = (await trackers.listMembers(adminPb, trackerId)).length - 1;
    throw badRequest(
      others > 0
        ? "The owner cannot leave while other members remain. Remove them first."
        : "The owner cannot leave their own tracker.",
      "owner_cannot_leave",
    );
  }

  // Members may not delete memberships themselves (the rule allows owners
  // only), so this runs as superuser on the membership just verified.
  await trackers.removeMember(await getAdminPb(), membership.id);

  let currentTrackerId = cookies.get(TRACKER_COOKIE)?.value ?? null;
  if (currentTrackerId === trackerId) {
    currentTrackerId = (await trackers.listForUser(locals.pb, user.id))[0]?.id ?? null;
    if (currentTrackerId) setTrackerCookie(cookies, currentTrackerId);
    else clearTrackerCookie(cookies);
  }
  return json({ data: { left: trackerId, currentTrackerId } });
});
