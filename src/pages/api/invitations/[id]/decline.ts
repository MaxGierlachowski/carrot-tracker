import { requireUser } from "@/server/auth";
import { badRequest, forbidden, handle, json, notFound } from "@/server/http";
import { invitations } from "@/server/repositories/misc";

export const POST = handle(async ({ params, locals }) => {
  const user = requireUser(locals);
  const id = params.id;
  if (!id) throw badRequest("Invitation id is required");

  const invitation = await invitations.getById(locals.pb, id);
  if (!invitation) throw notFound("Invitation not found");
  if (invitation.invitedEmail !== user.email.toLowerCase()) {
    throw forbidden("That invitation was sent to a different address");
  }

  await invitations.setStatus(locals.pb, id, "declined");
  return json({ success: true });
});
