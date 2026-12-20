import { requireTracker } from "@/server/auth";
import { handle, json } from "@/server/http";
import { pending } from "@/server/services/budgets";

/** Recent bookings that may belong to a budget, and what was counted lately. */
export const GET = handle(async ({ locals, cookies }) => {
  const { trackerId } = await requireTracker(locals, cookies);
  return json({ data: await pending(locals.pb, trackerId) });
});
