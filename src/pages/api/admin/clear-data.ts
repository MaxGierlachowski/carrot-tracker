import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import * as recurringRepo from "@/server/repositories/recurring";
import * as transactionsRepo from "@/server/repositories/transactions";

/**
 * Deletes every transaction and recurring series in the active tracker.
 *
 * Owner-only, and scoped to the active tracker.
 */
export const POST = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const templates = await recurringRepo.listForTracker(locals.pb, trackerId);
  // Templates cascade to their occurrences, so remove them first.
  for (const t of templates) await recurringRepo.remove(locals.pb, t.id);

  const removed = await transactionsRepo.removeWhere(locals.pb, { trackerId });

  return json({ data: { transactionsDeleted: removed, seriesDeleted: templates.length } });
});
