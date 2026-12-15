import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, notFound, parse } from "@/server/http";
import { rules } from "@/server/repositories/categorization";
import { recordId } from "@/shared/schemas";

/** Forgets a learned rule. Rows it already categorized keep their category. */
export const DELETE = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const id = parse(recordId, params.id);
  const rule = await rules.get(locals.pb, trackerId, id);
  if (!rule) throw notFound("Rule not found");
  await rules.remove(locals.pb, rule.id);
  return json({ success: true });
});
