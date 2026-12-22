/**
 * Asks a provider which models it offers: for the settings model picker and
 * the "Test connection" button. One GET, the key in the Authorization header
 * only; error messages say what failed, never with which key.
 */
import { t } from "@/lib/i18n";
import type { AiProvider } from "@/shared/types";

import type { StoredAiConfig } from "../../repositories/trackerSettings";
import { unsafeBaseUrlReason } from "./endpoint";
import { resolveJev, resolveLitellm, type ServerProviders } from "./resolve";

const TIMEOUT_MS = 15_000;

export interface ModelsTarget {
  url: string;
  apiKey: string;
  /** The model categorization would use. */
  model: string;
}

export class ModelsError extends Error {}

const trimSlash = (url: string) => url.trim().replace(/\/+$/, "");

/** Where to ask, with which key, or why this provider cannot be asked. */
export function modelsTarget(
  provider: AiProvider,
  tracker: Pick<StoredAiConfig, "litellm" | "jev">,
  server: ServerProviders,
): ModelsTarget | { error: string } {
  if (provider === "jev") {
    const jev = resolveJev(tracker.jev, server.jev);
    if (!jev) return { error: t("No TypeSafe Jev API key is set.") };
    const { baseUrl, apiKey, model } = jev.config;
    return { url: `${trimSlash(baseUrl)}/v1/models`, apiKey, model };
  }
  const litellm = resolveLitellm(tracker.litellm, server.litellm);
  if (litellm) {
    const { baseURL, apiKey, model } = litellm.endpoint;
    return { url: `${baseURL}/models`, apiKey, model };
  }
  const own = tracker.litellm.baseUrl;
  const isOwn = own && trimSlash(own) !== trimSlash(server.litellm.baseUrl ?? "");
  if (isOwn && !tracker.litellm.apiKey)
    return { error: t("A custom base URL needs its own API key.") };
  const unsafe = isOwn && unsafeBaseUrlReason(trimSlash(own));
  if (unsafe) return { error: t(unsafe) };
  return { error: t("No LiteLLM endpoint is configured. Enter a base URL and an API key.") };
}

function describeStatus(status: number): string {
  if (status === 401 || status === 403) return t("The API key was rejected.");
  if (status === 404) return t("No models endpoint at this URL.");
  if (status === 429) return t("Rate limited by the provider. Try again shortly.");
  return t("The provider answered with HTTP {status}.", { status });
}

const parseModels = (payload: unknown): string[] => {
  const list = payload && typeof payload === "object" && "data" in payload ? payload.data : payload;
  if (!Array.isArray(list)) throw new ModelsError(t("The provider sent an unexpected answer."));
  const ids = list.map((m: unknown) =>
    typeof m === "string" ? m : m && typeof m === "object" && "id" in m ? m.id : null,
  );
  return ids.filter((id): id is string => typeof id === "string" && id.length > 0).sort();
};

/** The model ids and how long the request took. Throws a ModelsError with a safe message. */
export async function listModels(
  target: ModelsTarget,
): Promise<{ models: string[]; latencyMs: number }> {
  const started = performance.now();
  let res: Response;
  try {
    res = await fetch(target.url, {
      headers: { Authorization: `Bearer ${target.apiKey}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    throw new ModelsError(
      isTimeout ? t("The provider did not answer in time.") : t("Could not reach the provider."),
    );
  }
  const latencyMs = Math.round(performance.now() - started);
  if (!res.ok) throw new ModelsError(describeStatus(res.status));
  const payload: unknown = await res.json().catch(() => null);
  return { models: parseModels(payload), latencyMs };
}
