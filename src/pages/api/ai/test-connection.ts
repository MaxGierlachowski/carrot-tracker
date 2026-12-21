import { t, tn } from "@/lib/i18n";
import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import { serverProviders } from "@/server/services/ai/client";
import { listModels, ModelsError, modelsTarget } from "@/server/services/ai/models";
import { testConnectionBody } from "@/shared/schemas";
import type { ConnectionTest } from "@/shared/types";

/**
 * "Test connection" in Settings -> AI: one models-list request to the
 * provider, with the form's unsaved values over the stored ones (an empty key
 * field means the stored key). Answers ok or the reason, and the latency;
 * never the key.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });
  const body = await readBody(request, testConnectionBody);

  const stored = await trackerSettings.getAiConfig(await getAdminPb(), trackerId);
  const draft = {
    apiKey: body.apiKey || null,
    model: body.model === undefined ? undefined : body.model || null,
  };
  const config = {
    litellm: {
      baseUrl: body.baseUrl === undefined ? stored.litellm.baseUrl : (body.baseUrl ?? null),
      apiKey: draft.apiKey ?? stored.litellm.apiKey,
      model: draft.model === undefined ? stored.litellm.model : draft.model,
    },
    jev: {
      apiKey: draft.apiKey ?? stored.jev.apiKey,
      model: draft.model === undefined ? stored.jev.model : draft.model,
    },
  };

  const target = modelsTarget(body.provider, config, serverProviders);
  const result = (r: ConnectionTest) => json({ data: r });
  if ("error" in target) return result({ ok: false, latencyMs: null, message: target.error });

  try {
    const { models, latencyMs } = await listModels(target);
    const isListed = !models.length || models.includes(target.model);
    const message = isListed
      ? tn(
          "Connected. {count} model available.",
          "Connected. {count} models available.",
          models.length,
        )
      : t('Connected, but the provider does not list the model "{model}".', {
          model: target.model,
        });
    return result({ ok: true, latencyMs, message });
  } catch (err) {
    if (!(err instanceof ModelsError)) throw err;
    return result({ ok: false, latencyMs: null, message: err.message });
  }
});
