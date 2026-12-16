import { afterEach, describe, expect, test, vi } from "vitest";

const env = vi.hoisted(() => ({
  LITELLM_BASE_URL: "https://litellm.example/v1" as string | undefined,
  LITELLM_API_KEY: "ll-key" as string | undefined,
  LITELLM_MODEL: "gpt-x" as string | undefined,
  TYPESAFE_API_KEY: undefined as string | undefined,
  TYPESAFE_MODEL: "jev-latest",
  TYPESAFE_BASE_URL: "https://api.typesafe.ai",
}));
const settings = vi.hoisted(() => ({ getAiConfig: vi.fn() }));

vi.mock("@/server/env", () => ({ env }));
vi.mock("../../repositories/trackerSettings", () => settings);

/** A fresh client module: it reads the environment once, on load. */
async function load(overrides: Partial<typeof env>) {
  Object.assign(env, overrides);
  vi.resetModules();
  return import("./client");
}

interface Stored {
  provider?: "auto" | "litellm" | "jev";
  customInstructions?: string;
  baseUrl?: string;
  apiKey?: string;
  jevKey?: string;
}

const tracker = (o: Stored, enabled = true) =>
  settings.getAiConfig.mockResolvedValue({
    enabled,
    provider: o.provider ?? "auto",
    customInstructions: o.customInstructions ?? null,
    litellm: { baseUrl: o.baseUrl ?? null, apiKey: o.apiKey ?? null, model: null },
    jev: { apiKey: o.jevKey ?? null, model: null },
  });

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
    expect(ai.jev).toBeNull();
    expect(ai.client).not.toBeNull();
    expect(ai.status).toBe("ok");
  });

  test("with a TypeSafe key, Jev first and LiteLLM as fallback", async () => {
    const client = await load({ TYPESAFE_API_KEY: "ts-key" });
    tracker({ customInstructions: "Coffee is food" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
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
    tracker({ baseUrl: "https://own.example/v1", apiKey: "own" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai.jev).toMatchObject({ apiKey: "ts-key", baseUrl: "https://api.typesafe.ai" });
  });

  test("AI switched off for the tracker: neither runs", async () => {
    const client = await load({ TYPESAFE_API_KEY: "ts-key" });
    tracker({}, false);
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai).toMatchObject({ jev: null, client: null, status: "disabled" });
  });

  test("the tracker's choice of LiteLLM leaves the server's Jev key unused", async () => {
    const client = await load({ TYPESAFE_API_KEY: "ts-key" });
    tracker({ provider: "litellm" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai.jev).toBeNull();
    expect(ai.client).not.toBeNull();
  });

  test("the tracker's own Jev key runs Jev without a server key", async () => {
    const client = await load({});
    tracker({ provider: "jev", jevKey: "own-jev" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai.jev).toMatchObject({ apiKey: "own-jev", model: "jev-latest" });
    expect(ai.client).not.toBeNull();
  });

  test("Jev chosen without any Jev key: not configured", async () => {
    const client = await load({});
    tracker({ provider: "jev" });
    const ai = await client.getTrackerAi({} as never, "t".repeat(15));
    expect(ai).toMatchObject({ jev: null, client: null, status: "not_configured" });
  });
});
