import { requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound } from "@/server/http";
import { invitations } from "@/server/repositories/misc";

/** Revokes a pending invitation. Owners only. */
export const DELETE = handle(async ({ params, locals }) => {
  const user = requireUser(locals);
  const id = params.id;
  if (!id) throw badRequest("Invitation id is required");

  const invitation = await invitations.getById(locals.pb, id);
  if (!invitation) throw notFound("Invitation not found");
  await requireMembership(locals.pb, invitation.trackerId, user.id, { owner: true });

  await invitations.remove(locals.pb, id);
  return json({ success: true });
});
