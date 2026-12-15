import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, notFound, readBody } from "@/server/http";
import { applyToSimilar } from "@/server/services/ai/feedback";
import { applySimilarBody } from "@/shared/schemas";

/**
 * After a correction: applies the row's category to every unconfirmed row of
 * the same merchant. `dryRun: true` only counts them, for a confirmation
 * prompt ("Apply to 12 similar transactions?").
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionId, dryRun } = await readBody(request, applySimilarBody);
  const result = await applyToSimilar(locals.pb, trackerId, transactionId, dryRun, user.id);
  if (!result) throw notFound("Transaction not found");
  return json({ data: result });
});
