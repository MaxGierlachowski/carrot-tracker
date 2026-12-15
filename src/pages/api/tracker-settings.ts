import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import { updateTrackerSettingsBody } from "@/shared/schemas";

/**
 * Per-tracker AI configuration.
 *
 * The stored API key is never returned; the response only says whether one is
 * set.
 */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const adminPb = await getAdminPb();
  return json({ data: await trackerSettings.get(adminPb, trackerId) });
});

export const PATCH = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const body = await readBody(request, updateTrackerSettingsBody);
  const adminPb = await getAdminPb();
  return json({ data: await trackerSettings.upsert(adminPb, trackerId, body) });
});
