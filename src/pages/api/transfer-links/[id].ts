import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound } from "@/server/http";
import { transferLinks } from "@/server/repositories/misc";

/**
 * Unlinks a transfer pair.
 *
 * A soft delete: the row is kept with status `unlinked` so auto-detection does
 * not immediately re-suggest the pair the user just rejected.
 */
export const DELETE = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const id = params.id;
  if (!id) throw badRequest("Link id is required");
  const link = await transferLinks.getById(locals.pb, id);
  if (!link) throw notFound("Transfer link not found");

  await transferLinks.unlink(locals.pb, id);
  return json({ success: true });
});
