import { requireMembership, requireUser } from "@/server/auth";
import { isUniqueViolation } from "@/server/db/errors";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, conflict, found, handle, json, parse, readBody } from "@/server/http";
import * as invitations from "@/server/repositories/invitations";
import * as trackers from "@/server/repositories/trackers";
import { chargeEmailBudget, emailInvitation } from "@/server/services/invitations";
import { createInvitationBody, recordId } from "@/shared/schemas";

export const POST = handle(async ({ params, request, locals }) => {
  const user = requireUser(locals);
  const trackerId = parse(recordId, params.id);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const { email } = await readBody(request, createInvitationBody);
  if (email === user.email.toLowerCase()) {
    throw badRequest("You are already a member of this tracker");
  }
  chargeEmailBudget(trackerId);

  const tracker = found(await trackers.getById(locals.pb, trackerId), "Tracker not found");

  let invitation;
  try {
    invitation = await invitations.create(locals.pb, { trackerId, email, invitedBy: user.id });
  } catch (err) {
    // The partial unique index allows only one pending invite per address.
    if (isUniqueViolation(err)) {
      throw conflict("An invitation is already pending for that address", "already_invited");
    }
    throw err;
  }

  try {
    await emailInvitation(invitation, tracker.name, user);
  } catch (err) {
    // Without the email the invitation is unreachable, so do not leave a
    // pending row that blocks re-inviting the same address.
    const adminPb = await getAdminPb();
    await invitations.remove(adminPb, invitation.id).catch((cleanupErr) => {
      console.error("[invite] could not remove the unsent invitation:", cleanupErr);
    });
    throw err;
  }

  return json({ data: { id: invitation.id, invitedEmail: email } }, 201);
});
