import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import { describeTrackerAi } from "@/server/services/ai/client";
import { updateTrackerSettingsBody } from "@/shared/schemas";

/**
 * Per-tracker AI configuration.
 *
 * The stored API keys are never returned; the response only says whether one
 * is set, with its last four characters. `active` says which provider
 * categorizes first and whose key it uses. Only owners may change it.
 */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const adminPb = await getAdminPb();
  const [settings, active] = await Promise.all([
    trackerSettings.get(adminPb, trackerId),
    describeTrackerAi(adminPb, trackerId),
  ]);
  return json({ data: { ...settings, active } });
});

export const PATCH = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const body = await readBody(request, updateTrackerSettingsBody);
  const adminPb = await getAdminPb();
  const saved = await trackerSettings.upsert(adminPb, trackerId, body);
  return json({ data: { ...saved, active: await describeTrackerAi(adminPb, trackerId) } });
});
