import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json } from "@/server/http";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import { serverAi } from "@/server/services/ai/client";
import { chooseEndpoint } from "@/server/services/ai/endpoint";

/**
 * Lists the models the tracker's endpoint offers, for the settings UI.
 *
 * The operator's key is only sent to the operator's base URL: a tracker that
 * configured its own base URL is asked about with its own key, or not at all
 * (see services/ai/endpoint.ts).
 */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const adminPb = await getAdminPb();
  const secret = await trackerSettings.getSecret(adminPb, trackerId);
  const endpoint = chooseEndpoint(secret, serverAi);
  if (!endpoint) return json({ data: [] });

  try {
    const res = await fetch(`${endpoint.baseURL}/models`, {
      headers: { Authorization: `Bearer ${endpoint.apiKey}` },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return json({ data: [] });
    const payload = (await res.json()) as { data?: Array<{ id?: string }> };
    const models = (payload.data ?? []).map((m) => m.id).filter((id): id is string => Boolean(id));
    return json({ data: models.sort() });
  } catch {
    // The proxy being unreachable must not break the settings page.
    return json({ data: [] });
  }
});
