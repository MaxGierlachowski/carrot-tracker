import { requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { decisionLog } from "@/server/repositories/categorization";
import { accuracyStats } from "@/server/services/ai/accuracy";

/** AI accuracy over time: how often the user kept the model's category. */
export const GET = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = params.id;
  if (!trackerId) throw badRequest("Tracker id is required");
  await requireMembership(locals.pb, trackerId, user.id);

  const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days") ?? 30)));
  const since = new Date();
  since.setDate(since.getDate() - days);

  const entries = await decisionLog.listForTracker(locals.pb, trackerId, since.toISOString());
  return json({ data: accuracyStats(entries) });
});
