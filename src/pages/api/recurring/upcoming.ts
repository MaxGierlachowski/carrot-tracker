import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, parse } from "@/server/http";
import { upcoming } from "@/server/services/recurring";
import { upcomingQuery } from "@/shared/schemas";
import type { UpcomingPayment } from "@/shared/types";

/**
 * The series' payments due in the next `days` days (default 30), soonest
 * first, for the Overview's "Coming up" card. Computed, not stored: none of
 * these count in any total until they are booked.
 */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { days } = parse(upcomingQuery, Object.fromEntries(url.searchParams));
  const data: UpcomingPayment[] = await upcoming(locals.pb, trackerId, days);
  return json({ data });
});
