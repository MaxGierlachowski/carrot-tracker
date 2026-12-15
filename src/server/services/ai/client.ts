/**
 * The OpenAI-compatible client for a tracker, built from the server
 * environment and the tracker's own AI settings.
 */
import OpenAI from "openai";
import type PocketBase from "pocketbase";

import { env } from "@/server/env";
import type { AiStatus, Id } from "@/shared/types";

import * as trackerSettings from "../../repositories/trackerSettings";
import { type AiEndpoint, chooseEndpoint } from "./endpoint";

/** Per request. The SDK retries 429s, 5xx and timeouts itself. */
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_RETRIES = 2;

export const serverAi = {
  baseUrl: env.LITELLM_BASE_URL ?? null,
  apiKey: env.LITELLM_API_KEY ?? null,
  model: env.LITELLM_MODEL ?? null,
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
  /** Set when AI can run. */
  client: OpenAI | null;
  model: string;
  customInstructions: string | null;
  /** `disabled` or `not_configured` when `client` is null, else `ok`. */
  status: AiStatus;
}

/** Whether, where and how this tracker's AI calls run. Superuser read. */
export async function getTrackerAi(adminPb: PocketBase, trackerId: Id): Promise<TrackerAi> {
  const record = await trackerSettings.raw(adminPb, trackerId);
  const model = record?.ai_model || serverAi.model || "";
  if (!record?.ai_enabled) {
    return { client: null, model, customInstructions: null, status: "disabled" };
  }
  const endpoint = chooseEndpoint(
    { baseUrl: record.ai_base_url, apiKey: record.ai_api_key, model: record.ai_model },
    serverAi,
  );
  if (!endpoint) {
    return { client: null, model, customInstructions: null, status: "not_configured" };
  }
  return {
    client: createClient(endpoint),
    model: endpoint.model,
    customInstructions: record.ai_custom_prompt || null,
    status: "ok",
  };
}
