import OpenAI from "openai";

import { env } from "@/server/env";

const baseURL = env.LITELLM_BASE_URL;
const apiKey = env.LITELLM_API_KEY;
const defaultModel = env.LITELLM_MODEL || "gpt-4o-mini";
const defaultTimeout = 180000;

let defaultClient: OpenAI | null = null;

export function getAIClient(overrides?: {
  baseURL?: string;
  apiKey?: string;
  timeout?: number;
}): OpenAI {
  if (overrides?.baseURL || overrides?.apiKey) {
    return new OpenAI({
      baseURL: overrides.baseURL,
      apiKey: overrides.apiKey,
      timeout: overrides.timeout ?? defaultTimeout,
      maxRetries: 1,
    });
  }

  if (!baseURL || !apiKey) {
    throw new Error(
      "LiteLLM client not configured. Set LITELLM_BASE_URL and LITELLM_API_KEY environment variables.",
    );
  }

  if (!defaultClient) {
    defaultClient = new OpenAI({
      baseURL,
      apiKey,
      timeout: defaultTimeout,
      maxRetries: 1,
    });
  }
  return defaultClient;
}

export function getDefaultModel(): string {
  return defaultModel;
}

export function isAIConfigured(overrides?: { baseURL?: string; apiKey?: string }): boolean {
  const effectiveBaseURL = overrides?.baseURL || baseURL;
  const effectiveApiKey = overrides?.apiKey || apiKey;
  return !!(effectiveBaseURL && effectiveApiKey);
}

export function clearAIClient(): void {
  defaultClient = null;
}
