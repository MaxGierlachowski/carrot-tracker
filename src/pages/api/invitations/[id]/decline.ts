import { requireUser } from "@/server/auth";
import { forbidden, found, handle, json, parse } from "@/server/http";
import * as invitations from "@/server/repositories/invitations";
import { recordId } from "@/shared/schemas";

export const POST = handle(async ({ params, locals }) => {
  const user = requireUser(locals);
  const id = parse(recordId, params.id);
  const invitation = found(await invitations.getById(locals.pb, id), "Invitation not found");
  if (invitation.invitedEmail !== user.email.toLowerCase()) {
    throw forbidden("That invitation was sent to a different address");
  }

  await invitations.setStatus(locals.pb, id, "declined");
  return json({ success: true });
});
