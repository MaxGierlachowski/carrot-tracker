import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import { summarize } from "@/server/services/reports";

export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const startDate = url.searchParams.get("startDate") ?? undefined;
  const endDate = url.searchParams.get("endDate") ?? undefined;
  const accountParam = url.searchParams.get("accountId");
  const accountId = accountParam && accountParam !== "null" ? accountParam : undefined;

  const summary = await summarize(locals.pb, {
    trackerId,
    userId: user.id,
    startDate,
    endDate,
    accountId,
  });
  return json({ data: summary });
});
