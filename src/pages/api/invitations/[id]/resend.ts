import { t } from "@/lib/i18n";
import { requireMembership, requireUser } from "@/server/auth";
import { badRequest, found, handle, json, parse } from "@/server/http";
import * as invitations from "@/server/repositories/invitations";
import {
  chargeEmailBudget,
  emailInvitation,
  resendWaitSeconds,
} from "@/server/services/invitations";
import { recordId } from "@/shared/schemas";

/**
 * Sends a pending invitation's email again and gives it a fresh expiry. Owners
 * only. Throttled per invitation (by its `last_sent_at`) and per tracker (the
 * same hourly budget new invitations draw on).
 */
export const POST = handle(async ({ params, locals }) => {
  const user = requireUser(locals);
  const id = parse(recordId, params.id);
  // Only owners of its tracker (and the invitee) can see an invitation.
  const invitation = found(await invitations.getById(locals.pb, id), "Invitation not found");
  await requireMembership(locals.pb, invitation.trackerId, user.id, { owner: true });

  if (invitation.status !== "pending") {
    throw badRequest("Only a pending invitation can be resent", "not_pending");
  }
  const wait = resendWaitSeconds(invitation.lastSentAt);
  if (wait > 0) {
    throw badRequest(
      t("This invitation was just sent. Try again in {wait} seconds.", { wait }),
      "too_soon",
    );
  }
  chargeEmailBudget(invitation.trackerId);

  const refreshed = await invitations.markResent(locals.pb, id);
  await emailInvitation(refreshed, refreshed.trackerName, user);

  const { token: _token, ...data } = refreshed;
  return json({ data });
});
