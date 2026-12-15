import { requireTracker } from "@/server/auth";
import { handle, json, parse } from "@/server/http";
import { defaultWindow } from "@/server/services/recurring";
import { spendingByCategory } from "@/server/services/reports";
import { periodQuery } from "@/shared/schemas";

/** Spending grouped by category, largest first. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const q = parse(periodQuery, Object.fromEntries(url.searchParams));

  // The statistics page's date filter starts empty, so a missing range means
  // the same bounded default `/api/statistics` uses rather than a bad request.
  const fallback = defaultWindow();
  const data = await spendingByCategory(locals.pb, {
    trackerId,
    userId: user.id,
    startDate: q.startDate ?? fallback.start,
    endDate: q.endDate ?? fallback.end,
    accountId: q.accountId,
  });
  return json({ data });
});
