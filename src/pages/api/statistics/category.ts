import { requireTracker } from "@/server/auth";
import { handle, json, parse } from "@/server/http";
import { defaultWindow } from "@/server/services/recurring";
import { categoryDetail } from "@/server/services/reports";
import { categoryDetailQuery } from "@/shared/schemas";

/** One category's bookings, largest first, with its top accounts and merchants. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const q = parse(categoryDetailQuery, Object.fromEntries(url.searchParams));

  // Same default window as `/api/statistics/by-category`, so the numbers match.
  const fallback = defaultWindow();
  const data = await categoryDetail(
    locals.pb,
    {
      trackerId,
      userId: user.id,
      startDate: q.startDate ?? fallback.start,
      endDate: q.endDate ?? fallback.end,
      accountId: q.accountId,
    },
    q.category,
  );
  return json({ data });
});
