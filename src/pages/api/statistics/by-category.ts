import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { defaultWindow } from "@/server/services/recurring";
import { spendingByCategory } from "@/server/services/reports";

/** Spending grouped by category, largest first. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  // The statistics page's date filter starts empty, so a missing range means
  // the same bounded default `/api/statistics` uses rather than a bad request.
  // It used to answer 400 and the card rendered the error instead of a chart.
  const fallback = defaultWindow();
  const startDate = url.searchParams.get("startDate") || fallback.start;
  const endDate = url.searchParams.get("endDate") || fallback.end;

  const accountParam = url.searchParams.get("accountId");
  const accountId = accountParam && accountParam !== "null" ? accountParam : undefined;

  const data = await spendingByCategory(locals.pb, {
    trackerId,
    userId: user.id,
    startDate,
    endDate,
    accountId,
  });
  return json({ data });
});
