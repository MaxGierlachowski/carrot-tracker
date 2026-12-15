import { daysBetween, shiftDays } from "@/lib/dates";
import { requireTracker } from "@/server/auth";
import { handle, json, parse } from "@/server/http";
import { summarize } from "@/server/services/reports";
import { summaryQuery } from "@/shared/schemas";

/**
 * The dashboard totals for a period.
 *
 * With `compare=previous` and both dates given, `previous` holds the totals of
 * the equally long period just before, for the "vs. last month" trend.
 */
export const GET = handle(async ({ locals, cookies, url }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const q = parse(summaryQuery, Object.fromEntries(url.searchParams));
  const scope = { trackerId, userId: user.id, accountId: q.accountId };

  const summary = await summarize(locals.pb, {
    ...scope,
    startDate: q.startDate,
    endDate: q.endDate,
  });
  if (q.compare !== "previous" || !q.startDate || !q.endDate) return json({ data: summary });

  const length = daysBetween(q.startDate, q.endDate) + 1;
  const previousPeriod = {
    startDate: shiftDays(q.startDate, -length),
    endDate: shiftDays(q.startDate, -1),
  };
  const previous = await summarize(locals.pb, { ...scope, ...previousPeriod });
  return json({ data: summary, previous: { ...previous, ...previousPeriod } });
});
