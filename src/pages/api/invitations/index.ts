import { requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { invitations } from "@/server/repositories/misc";

/** Pending invitations addressed to the signed-in user. */
export const GET = handle(async ({ locals }) => {
  const user = requireUser(locals);
  return json({ data: await invitations.listForEmail(locals.pb, user.email.toLowerCase()) });
});
