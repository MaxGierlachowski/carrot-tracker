/**
 * The AI a tracker's categorization uses, from the tracker's own AI settings
 * (provider, keys, models) with the server environment as the default; see
 * resolve.ts for the rules. Jev answers first when chosen, with the
 * OpenAI-compatible (LiteLLM) client as its fallback.
 */
import OpenAI from "openai";
import type PocketBase from "pocketbase";

import { env } from "@/server/env";
import type { ActiveAi, AiStatus, Id } from "@/shared/types";

import * as trackerSettings from "../../repositories/trackerSettings";
import type { AiEndpoint } from "./endpoint";
import type { JevConfig } from "./jev";
import { describeAi, resolveAi, type ServerProviders } from "./resolve";

/** Per request. The SDK retries 429s, 5xx and timeouts itself. */
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_RETRIES = 2;

export const serverAi = {
  baseUrl: env.LITELLM_BASE_URL ?? null,
  apiKey: env.LITELLM_API_KEY ?? null,
  model: env.LITELLM_MODEL ?? null,
};

export const serverProviders: ServerProviders = {
  litellm: serverAi,
  jev: {
    apiKey: env.TYPESAFE_API_KEY ?? null,
    model: env.TYPESAFE_MODEL,
    baseUrl: env.TYPESAFE_BASE_URL,
  },
};

export function createClient(endpoint: AiEndpoint): OpenAI {
  return new OpenAI({
    baseURL: endpoint.baseURL,
    apiKey: endpoint.apiKey,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: MAX_RETRIES,
  });
}

export interface TrackerAi {
  /** Jev, when chosen (or auto) and a Jev key is available. */
  jev: JevConfig | null;
  /** LiteLLM: the only model without Jev, the fallback with it. */
  client: OpenAI | null;
  model: string;
  customInstructions: string | null;
  /** `disabled` or `not_configured` when neither can run, else `ok`. */
  status: AiStatus;
}

/** Whether, where and how this tracker's AI calls run. Superuser read. */
export async function getTrackerAi(adminPb: PocketBase, trackerId: Id): Promise<TrackerAi> {
  const config = await trackerSettings.getAiConfig(adminPb, trackerId);
  const model = config.litellm.model || serverAi.model || "";
  const off = { jev: null, client: null, model, customInstructions: null };
  if (!config.enabled) return { ...off, status: "disabled" };

  const { customInstructions } = config;
  const { jev, litellm, primary } = resolveAi(config, serverProviders);
  if (!primary) return { ...off, status: "not_configured" };
  return {
    jev: jev && { ...jev.config, customInstructions },
    client: litellm ? createClient(litellm.endpoint) : null,
    model: litellm?.endpoint.model ?? model,
    customInstructions,
    status: "ok",
  };
}

/** The settings card's summary of which provider runs, with whose key. */
export async function describeTrackerAi(adminPb: PocketBase, trackerId: Id): Promise<ActiveAi> {
  const config = await trackerSettings.getAiConfig(adminPb, trackerId);
  return describeAi(resolveAi(config, serverProviders), serverProviders);
}
