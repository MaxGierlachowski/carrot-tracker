/**
 * Which AI providers a tracker's categorization runs with: the tracker's own
 * choice and keys first, the server environment as the default.
 *
 * - `litellm`: LiteLLM alone.
 * - `jev`: Jev first, LiteLLM for the rows Jev could not answer. Without a
 *   Jev key nothing runs: an explicit choice never silently switches.
 * - `auto`: as `jev` when a Jev key is available (the tracker's or the
 *   server's), else as `litellm`.
 *
 * Jev always goes to the operator's TYPESAFE_BASE_URL; LiteLLM follows
 * chooseEndpoint, so the operator's key only goes to the operator's URL.
 *
 * Pure, so the offline evaluation shares it and it is unit-tested without an
 * environment.
 */
import type { ActiveAi, AiKeySource, AiProvider } from "@/shared/types";

import type { StoredAiConfig } from "../../repositories/trackerSettings";
import { type AiEndpoint, chooseEndpoint, type ServerAiConfig } from "./endpoint";
import type { JevConfig } from "./jev";

export interface ServerProviders {
  litellm: ServerAiConfig;
  jev: { apiKey: string | null; model: string; baseUrl: string };
}

export type TrackerProviders = Pick<StoredAiConfig, "provider" | "litellm" | "jev">;

export interface ResolvedAi {
  jev: { config: JevConfig; keySource: AiKeySource } | null;
  litellm: { endpoint: AiEndpoint; keySource: AiKeySource } | null;
  /** Answers first; null when nothing can run. */
  primary: AiProvider | null;
}

export function resolveJev(
  tracker: TrackerProviders["jev"],
  server: ServerProviders["jev"],
): ResolvedAi["jev"] {
  const apiKey = tracker.apiKey || server.apiKey;
  if (!apiKey) return null;
  return {
    config: { apiKey, model: tracker.model || server.model, baseUrl: server.baseUrl },
    keySource: tracker.apiKey ? "tracker" : "server",
  };
}

export function resolveLitellm(
  tracker: TrackerProviders["litellm"],
  server: ServerAiConfig,
): ResolvedAi["litellm"] {
  const endpoint = chooseEndpoint(tracker, server);
  return endpoint && { endpoint, keySource: tracker.apiKey ? "tracker" : "server" };
}

export function resolveAi(tracker: TrackerProviders, server: ServerProviders): ResolvedAi {
  const jev = tracker.provider === "litellm" ? null : resolveJev(tracker.jev, server.jev);
  if (tracker.provider === "jev" && !jev) return { jev: null, litellm: null, primary: null };
  const litellm = resolveLitellm(tracker.litellm, server.litellm);
  return { jev, litellm, primary: jev ? "jev" : litellm ? "litellm" : null };
}

/** The settings card's summary: no keys, only where they come from. */
export function describeAi(resolved: ResolvedAi, server: ServerProviders): ActiveAi {
  const { jev, litellm, primary } = resolved;
  const first =
    primary === "jev" && jev
      ? { model: jev.config.model, keySource: jev.keySource }
      : primary === "litellm" && litellm
        ? { model: litellm.endpoint.model, keySource: litellm.keySource }
        : null;
  return {
    provider: primary,
    model: first?.model ?? null,
    keySource: first?.keySource ?? null,
    hasFallback: primary === "jev" && Boolean(litellm),
    serverDefaults: {
      litellm: Boolean(server.litellm.baseUrl && server.litellm.apiKey),
      jev: Boolean(server.jev.apiKey),
      litellmModel: server.litellm.model ?? null,
      jevModel: server.jev.model,
    },
  };
}
