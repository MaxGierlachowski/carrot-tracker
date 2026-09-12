import { requireMembership, requireUser } from "@/server/auth";
import { isUniqueViolation } from "@/server/db/errors";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, conflict, handle, json, notFound, readBody } from "@/server/http";
import { invitations } from "@/server/repositories/misc";
import * as trackers from "@/server/repositories/trackers";
import { sendTrackerInvitationEmail } from "@/server/services/email";
import { createInvitationBody } from "@/shared/schemas";

/** Per-tracker hourly cap, so an owner cannot use invitations to send mail in
 *  bulk. Per process, which is enough for a single container. */
const sent = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 10;

function rateLimited(trackerId: string): boolean {
  const now = Date.now();
  const entry = sent.get(trackerId);
  if (!entry || now > entry.resetAt) {
    sent.set(trackerId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

export const POST = handle(async ({ params, request, locals }) => {
  const user = requireUser(locals);
  const trackerId = params.id;
  if (!trackerId) throw badRequest("Tracker id is required");

  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const { email } = await readBody(request, createInvitationBody);
  if (email === user.email.toLowerCase()) {
    throw badRequest("You are already a member of this tracker");
  }
  if (rateLimited(trackerId)) {
    throw badRequest(
      "Too many invitations sent for this tracker. Try again later.",
      "rate_limited",
    );
  }

  const tracker = await trackers.getById(locals.pb, trackerId);
  if (!tracker) throw notFound("Tracker not found");

  let invitation;
  try {
    invitation = await invitations.create(locals.pb, {
      trackerId,
      email,
      invitedBy: user.id,
    });
  } catch (err) {
    // The partial unique index allows only one pending invite per address.
    if (isUniqueViolation(err)) {
      throw conflict("An invitation is already pending for that address", "already_invited");
    }
    throw err;
  }

  try {
    await sendTrackerInvitationEmail({
      to: email,
      trackerName: tracker.name,
      inviterName: user.name ?? user.email,
      inviterEmail: user.email,
      token: invitation.token,
      expiresAt: invitation.expiresAt,
    });
  } catch (err) {
    // Without the email the invitation is unreachable, so do not leave a
    // pending row that blocks re-inviting the same address.
    const adminPb = await getAdminPb();
    await invitations.remove(adminPb, invitation.id).catch(() => {});
    throw err;
  }

  return json({ data: { id: invitation.id, invitedEmail: email } }, 201);
});
