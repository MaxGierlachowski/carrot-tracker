import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, parse } from "@/server/http";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import { serverProviders } from "@/server/services/ai/client";
import { listModels, ModelsError, modelsTarget } from "@/server/services/ai/models";
import { modelsQuery } from "@/shared/schemas";
import type { ModelList } from "@/shared/types";

/**
 * Lists the models a provider offers the tracker, for the settings UI:
 * `?provider=litellm` (default) or `?provider=jev`, each with the key the
 * tracker would categorize with.
 *
 * The operator's LiteLLM key is only sent to the operator's base URL: a
 * tracker that configured its own base URL is asked about with its own key,
 * or not at all (see services/ai/endpoint.ts). A provider that cannot be
 * reached answers an empty list and the reason, so the page still works and
 * the model can be typed by hand.
 */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });
  const { provider } = parse(modelsQuery, Object.fromEntries(url.searchParams));

  const config = await trackerSettings.getAiConfig(await getAdminPb(), trackerId);
  const target = modelsTarget(provider, config, serverProviders);
  if ("error" in target)
    return json<{ data: ModelList }>({ data: { models: [], error: target.error } });

  try {
    const { models } = await listModels(target);
    return json<{ data: ModelList }>({ data: { models, error: null } });
  } catch (err) {
    if (!(err instanceof ModelsError)) throw err;
    return json<{ data: ModelList }>({ data: { models: [], error: err.message } });
  }
});
