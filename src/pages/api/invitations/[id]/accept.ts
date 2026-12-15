import { requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { found, handle, json, parse } from "@/server/http";
import * as invitations from "@/server/repositories/invitations";
import { acceptInvitation, outcomeError } from "@/server/services/invitations";
import { setTrackerCookie } from "@/server/session";
import { recordId } from "@/shared/schemas";

export const POST = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const id = parse(recordId, params.id);
  const invitation = found(await invitations.getById(locals.pb, id), "Invitation not found");

  const outcome = await acceptInvitation(await getAdminPb(), invitation, user);
  const error = outcomeError(outcome);
  if (error) throw error;

  setTrackerCookie(cookies, invitation.trackerId);
  return json({ data: { trackerId: invitation.trackerId, trackerName: invitation.trackerName } });
});
