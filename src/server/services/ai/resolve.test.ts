import { describe, expect, test } from "vitest";

import { describeAi, resolveAi, type ServerProviders, type TrackerProviders } from "./resolve";

const SERVER_URL = "https://litellm.example/v1";

const server = (o: { litellm?: boolean; jev?: boolean }): ServerProviders => ({
  litellm: o.litellm
    ? { baseUrl: SERVER_URL, apiKey: "server-ll", model: "gpt-x" }
    : { baseUrl: null, apiKey: null, model: null },
  jev: {
    apiKey: o.jev ? "server-jev" : null,
    model: "jev-latest",
    baseUrl: "https://api.typesafe.ai",
  },
});

const tracker = (
  provider: TrackerProviders["provider"],
  o: { llKey?: string; jevKey?: string; baseUrl?: string; jevModel?: string } = {},
): TrackerProviders => ({
  provider,
  litellm: { baseUrl: o.baseUrl ?? null, apiKey: o.llKey ?? null, model: null },
  jev: { apiKey: o.jevKey ?? null, model: o.jevModel ?? null },
});

describe("provider resolution: tracker setting x server environment", () => {
  test.each([
    // provider, tracker keys, server env, primary, fallback
    ["auto", {}, { litellm: true }, "litellm", false],
    ["auto", {}, { litellm: true, jev: true }, "jev", true],
    ["auto", {}, { jev: true }, "jev", false],
    ["auto", {}, {}, null, false],
    ["auto", { jevKey: "own-jev" }, { litellm: true }, "jev", true],
    ["litellm", {}, { litellm: true, jev: true }, "litellm", false],
    ["litellm", { jevKey: "own-jev" }, { litellm: true }, "litellm", false],
    ["litellm", {}, { jev: true }, null, false],
    ["jev", {}, { litellm: true }, null, false],
    ["jev", {}, { litellm: true, jev: true }, "jev", true],
    ["jev", { jevKey: "own-jev" }, {}, "jev", false],
  ] as const)("%s with %o on server %o -> %s", (provider, keys, env, primary, hasFallback) => {
    const resolved = resolveAi(tracker(provider, keys), server(env));
    expect(resolved.primary).toBe(primary);
    expect(describeAi(resolved, server(env)).hasFallback).toBe(hasFallback);
  });

  test("the tracker's Jev key and model win over the server's", () => {
    const { jev } = resolveAi(
      tracker("auto", { jevKey: "own-jev", jevModel: "jev-1" }),
      server({ jev: true }),
    );
    expect(jev).toEqual({
      config: { apiKey: "own-jev", model: "jev-1", baseUrl: "https://api.typesafe.ai" },
      keySource: "tracker",
    });
  });

  test("the server's Jev key is reported as such", () => {
    const resolved = resolveAi(tracker("jev"), server({ jev: true }));
    expect(describeAi(resolved, server({ jev: true }))).toMatchObject({
      provider: "jev",
      model: "jev-latest",
      keySource: "server",
    });
  });

  test("the operator's LiteLLM key never goes to a tracker's own base URL", () => {
    const own = resolveAi(
      tracker("litellm", { baseUrl: "https://own.example/v1" }),
      server({ litellm: true }),
    );
    expect(own.litellm).toBeNull();
    const withKey = resolveAi(
      tracker("litellm", { baseUrl: "https://own.example/v1", llKey: "own-ll" }),
      server({ litellm: true }),
    );
    expect(withKey.litellm).toMatchObject({
      endpoint: { baseURL: "https://own.example/v1", apiKey: "own-ll" },
      keySource: "tracker",
    });
  });
});
