import { requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import { categorizationLog } from "@/server/repositories/misc";

/** AI accuracy over time: how often the user kept the suggested category. */
export const GET = handle(async ({ params, locals, url }) => {
  const user = requireUser(locals);
  const trackerId = params.id;
  if (!trackerId) throw badRequest("Tracker id is required");
  await requireMembership(locals.pb, trackerId, user.id);

  const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days") ?? 30)));
  const since = new Date();
  since.setDate(since.getDate() - days);

  const entries = await categorizationLog.listForTracker(locals.pb, trackerId, {
    since: since.toISOString(),
  });

  const byDay = new Map<string, { total: number; correct: number; confidence: number }>();
  for (const e of entries) {
    const day = e.created.slice(0, 10);
    const bucket = byDay.get(day) ?? { total: 0, correct: 0, confidence: 0 };
    bucket.total += 1;
    // No correction recorded means the user accepted the suggestion.
    if (!e.userCorrectedCategory || e.userCorrectedCategory === e.aiCategory) bucket.correct += 1;
    bucket.confidence += e.aiConfidence ?? 0;
    byDay.set(day, bucket);
  }

  const series = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      total: v.total,
      correct: v.correct,
      accuracy: v.total ? Math.round((v.correct / v.total) * 1000) / 10 : 0,
      averageConfidence: v.total ? Math.round((v.confidence / v.total) * 100) / 100 : 0,
    }));

  const total = entries.length;
  const correct = entries.filter(
    (e) => !e.userCorrectedCategory || e.userCorrectedCategory === e.aiCategory,
  ).length;

  const confidence = entries.reduce((sum, e) => sum + (e.aiConfidence ?? 0), 0);

  return json({
    data: {
      series,
      summary: {
        total,
        correct,
        accuracy: total ? Math.round((correct / total) * 1000) / 10 : 0,
        averageConfidence: total ? Math.round((confidence / total) * 100) / 100 : 0,
      },
    },
  });
});
