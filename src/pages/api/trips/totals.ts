import { requireTracker } from "@/server/auth";
import { handle, json } from "@/server/http";
import { tripTotals } from "@/server/services/trips";

/** Bookings and money per trip, for the trip cards. One request for the whole grid. */
export const GET = handle(async ({ locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  return json({ data: await tripTotals(locals.pb, trackerId, user.id) });
});
