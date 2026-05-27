import OpenAI from "openai";

const baseURL = (import.meta.env.LITELLM_BASE_URL || process.env.LITELLM_BASE_URL) as
  | string
  | undefined;
const apiKey = (import.meta.env.LITELLM_API_KEY || process.env.LITELLM_API_KEY) as
  | string
  | undefined;
const defaultModel = (import.meta.env.LITELLM_MODEL || process.env.LITELLM_MODEL || "gpt-4o-mini") as string;
const defaultTimeout = 30000;

let client: OpenAI | null = null;

export function getAIClient(overrides?: { baseURL?: string; apiKey?: string; timeout?: number }): OpenAI {
  const effectiveBaseURL = overrides?.baseURL || baseURL;
  const effectiveApiKey = overrides?.apiKey || apiKey;
  const effectiveTimeout = overrides?.timeout || defaultTimeout;

  if (!effectiveBaseURL || !effectiveApiKey) {
    throw new Error(
      "LiteLLM client not configured. Set LITELLM_BASE_URL and LITELLM_API_KEY environment variables."
    );
  }

  if (!client) {
    client = new OpenAI({
      baseURL: effectiveBaseURL,
      apiKey: effectiveApiKey,
      timeout: effectiveTimeout,
      maxRetries: 1,
    });
  }
  return client;
}

export function getDefaultModel(): string {
  return defaultModel;
}

export function isAIConfigured(): boolean {
  return !!(baseURL && apiKey);
}

export function clearAIClient(): void {
  client = null;
}
