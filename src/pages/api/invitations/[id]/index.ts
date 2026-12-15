import { requireMembership, requireUser } from "@/server/auth";
import { found, handle, json, parse } from "@/server/http";
import * as invitations from "@/server/repositories/invitations";
import { recordId } from "@/shared/schemas";

/** Revokes a pending invitation. Owners only. */
export const DELETE = handle(async ({ params, locals }) => {
  const user = requireUser(locals);
  const id = parse(recordId, params.id);
  const invitation = found(await invitations.getById(locals.pb, id), "Invitation not found");
  await requireMembership(locals.pb, invitation.trackerId, user.id, { owner: true });

  await invitations.remove(locals.pb, id);
  return json({ success: true });
});
