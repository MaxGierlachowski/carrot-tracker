import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { listSuggestions } from "@/server/services/recurringSuggestions";
import type { RecurringSuggestion } from "@/shared/types";

/**
 * Recurring payments found in the last ~15 months that are not a series yet,
 * most confident first. Nothing is created until one is accepted.
 */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const data: RecurringSuggestion[] = await listSuggestions(locals.pb, trackerId);
  return json({ data });
});
