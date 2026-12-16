import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { listOpenGroups } from "@/server/services/ai/groups";
import type { OpenGroup } from "@/shared/types";

/**
 * Bookings still filed under "other" or marked for review, grouped by similar
 * merchant. Filing a group goes through the bulk setCategory action, which
 * confirms the rows and teaches a rule.
 */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const data: OpenGroup[] = await listOpenGroups(locals.pb, trackerId);
  return json({ data });
});
