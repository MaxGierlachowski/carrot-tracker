import { requireMembership, requireUser } from "@/server/auth";
import { handle, json, parse } from "@/server/http";
import * as decisionLog from "@/server/repositories/categorizationLog";
import { accuracyStats } from "@/server/services/ai/accuracy";
import { aiStatsQuery, recordId } from "@/shared/schemas";

/** AI accuracy over time: how often the user kept the model's category. */
export const GET = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = parse(recordId, params.id);
  await requireMembership(locals.pb, trackerId, user.id);

  const { days } = parse(aiStatsQuery, Object.fromEntries(url.searchParams));
  const since = new Date();
  since.setDate(since.getDate() - days);

  const entries = await decisionLog.listForTracker(locals.pb, trackerId, since.toISOString());
  return json({ data: accuracyStats(entries) });
});
