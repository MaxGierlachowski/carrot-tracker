import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { env } from "@/server/env";
import { handle, json } from "@/server/http";
import { trackerSettings } from "@/server/repositories/misc";

/** Lists the models the configured LiteLLM proxy offers, for the settings UI. */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const adminPb = await getAdminPb();
  const secret = await trackerSettings.getSecret(adminPb, trackerId);

  const baseUrl = secret.baseUrl ?? env.LITELLM_BASE_URL;
  const apiKey = secret.apiKey ?? env.LITELLM_API_KEY;
  if (!baseUrl || !apiKey) return json({ data: [] });

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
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
