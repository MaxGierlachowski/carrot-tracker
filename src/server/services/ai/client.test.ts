import { afterEach, describe, expect, test, vi } from "vitest";

const env = vi.hoisted(() => ({
  LITELLM_BASE_URL: "https://litellm.example/v1" as string | undefined,
  LITELLM_API_KEY: "ll-key" as string | undefined,
  LITELLM_MODEL: "gpt-x" as string | undefined,
  TYPESAFE_API_KEY: undefined as string | undefined,
  TYPESAFE_MODEL: "jev-latest",
  TYPESAFE_BASE_URL: "https://api.typesafe.ai",
}));
const settings = vi.hoisted(() => ({ raw: vi.fn() }));

vi.mock("@/server/env", () => ({ env }));
vi.mock("../../repositories/trackerSettings", () => settings);

/** A fresh client module: it reads the environment once, on load. */
async function load(overrides: Partial<typeof env>) {
  Object.assign(env, overrides);
  vi.resetModules();
  return import("./client");
}

const tracker = (record: Record<string, unknown>) =>
  settings.raw.mockResolvedValue({ ai_enabled: true, ai_custom_prompt: "", ...record });

afterEach(() => {
  Object.assign(env, {
    LITELLM_BASE_URL: "https://litellm.example/v1",
    LITELLM_API_KEY: "ll-key",
    TYPESAFE_API_KEY: undefined,
  });
});

describe("provider selection", () => {
  test("without a TypeSafe key, LiteLLM alone", async () => {
    const client = await load({});
    tracker({});
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(client.aiProvider).toBe("litellm");
    expect(ai.jev).toBeNull();
    expect(ai.client).not.toBeNull();
    expect(ai.status).toBe("ok");
  });

  test("with a TypeSafe key, Jev first and LiteLLM as fallback", async () => {
    const client = await load({ TYPESAFE_API_KEY: "ts-key" });
    tracker({ ai_custom_prompt: "Coffee is food" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(client.aiProvider).toBe("jev");
    expect(ai.jev).toEqual({
      apiKey: "ts-key",
      model: "jev-latest",
      baseUrl: "https://api.typesafe.ai",
      customInstructions: "Coffee is food",
    });
    expect(ai.client).not.toBeNull();
  });

  test("Jev runs even with no LiteLLM configured", async () => {
    const client = await load({
      TYPESAFE_API_KEY: "ts-key",
      LITELLM_BASE_URL: undefined,
      LITELLM_API_KEY: undefined,
    });
    tracker({});
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai).toMatchObject({ client: null, status: "ok" });
    expect(ai.jev).not.toBeNull();
  });

  test("a tracker's own endpoint only replaces LiteLLM, never Jev", async () => {
    const client = await load({ TYPESAFE_API_KEY: "ts-key" });
    tracker({ ai_base_url: "https://own.example/v1", ai_api_key: "own" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai.jev).toMatchObject({ apiKey: "ts-key", baseUrl: "https://api.typesafe.ai" });
  });

  test("AI switched off for the tracker: neither runs", async () => {
    const client = await load({ TYPESAFE_API_KEY: "ts-key" });
    settings.raw.mockResolvedValue({ ai_enabled: false });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai).toMatchObject({ jev: null, client: null, status: "disabled" });
  });
});
