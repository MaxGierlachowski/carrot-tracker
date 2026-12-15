import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { rules } from "@/server/repositories/categorization";
import type { CategoryRule } from "@/shared/types";

/** The merchant -> category rules this tracker learned from corrections. */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const data: CategoryRule[] = await rules.list(locals.pb, trackerId);
  return json({ data });
});
