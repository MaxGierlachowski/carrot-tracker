import { requireTracker } from "@/server/auth";
import { found, handle, json, parse } from "@/server/http";
import * as transferLinks from "@/server/repositories/transferLinks";
import { recordId } from "@/shared/schemas";

/**
 * Unlinks a transfer pair.
 *
 * A soft delete: the row is kept with status `unlinked` so auto-detection does
 * not immediately re-suggest the pair the user just rejected.
 */
export const DELETE = handle(async ({ params, locals, cookies }) => {
  const { trackerId } = await requireTracker(locals, cookies);
  const id = parse(recordId, params.id);
  found(await transferLinks.getInTracker(locals.pb, trackerId, id), "Transfer link not found");

  await transferLinks.unlink(locals.pb, id);
  return json({ success: true });
});
