/**
 * The AI a tracker's categorization uses, built from the server environment
 * and the tracker's own AI settings: Jev when TYPESAFE_API_KEY is set, with
 * the OpenAI-compatible (LiteLLM) client as its fallback; otherwise LiteLLM
 * alone. A tracker's own base URL and key only ever apply to LiteLLM.
 */
import OpenAI from "openai";
import type PocketBase from "pocketbase";

import { env } from "@/server/env";
import type { AiProvider, AiStatus, Id } from "@/shared/types";

import * as trackerSettings from "../../repositories/trackerSettings";
import { type AiEndpoint, chooseEndpoint } from "./endpoint";
import type { JevConfig } from "./jev";

/** Per request. The SDK retries 429s, 5xx and timeouts itself. */
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_RETRIES = 2;

export const serverAi = {
  baseUrl: env.LITELLM_BASE_URL ?? null,
  apiKey: env.LITELLM_API_KEY ?? null,
  model: env.LITELLM_MODEL ?? null,
};

const serverJev: Omit<JevConfig, "customInstructions"> | null = env.TYPESAFE_API_KEY
  ? { apiKey: env.TYPESAFE_API_KEY, model: env.TYPESAFE_MODEL, baseUrl: env.TYPESAFE_BASE_URL }
  : null;

/** The provider that answers categorization first. */
export const aiProvider: AiProvider = serverJev ? "jev" : "litellm";

export function createClient(endpoint: AiEndpoint): OpenAI {
  return new OpenAI({
    baseURL: endpoint.baseURL,
    apiKey: endpoint.apiKey,
    timeout: REQUEST_TIMEOUT_MS,
    maxRetries: MAX_RETRIES,
  });
}

export interface TrackerAi {
  /** Jev, when the server has a TypeSafe key and the tracker has AI on. */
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
  const record = await trackerSettings.raw(adminPb, trackerId);
  const model = record?.ai_model || serverAi.model || "";
  const off = { jev: null, client: null, model, customInstructions: null };
  if (!record?.ai_enabled) return { ...off, status: "disabled" };

  const customInstructions = record.ai_custom_prompt || null;
  const jev = serverJev && { ...serverJev, customInstructions };
  const endpoint = chooseEndpoint(
    { baseUrl: record.ai_base_url, apiKey: record.ai_api_key, model: record.ai_model },
    serverAi,
  );
  if (!jev && !endpoint) return { ...off, status: "not_configured" };
  return {
    jev,
    client: endpoint ? createClient(endpoint) : null,
    model: endpoint?.model ?? model,
    customInstructions,
    status: "ok",
  };
}
