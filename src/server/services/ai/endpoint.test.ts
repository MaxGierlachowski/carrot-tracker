import { describe, expect, test } from "vitest";

import { chooseEndpoint, DEFAULT_MODEL, unsafeBaseUrlReason } from "./endpoint";

const server = {
  baseUrl: "https://llm.operator.example/v1/",
  apiKey: "operator-key",
  model: "gpt-x",
};

describe("chooseEndpoint", () => {
  test("no tracker settings: the server endpoint with the server key", () => {
    expect(chooseEndpoint({}, server)).toEqual({
      baseURL: "https://llm.operator.example/v1",
      apiKey: "operator-key",
      model: "gpt-x",
      isCustom: false,
    });
  });

  test("a tracker key alone goes to the server URL", () => {
    expect(chooseEndpoint({ apiKey: "own" }, server)).toMatchObject({
      baseURL: "https://llm.operator.example/v1",
      apiKey: "own",
    });
  });

  test("a custom base URL never receives the operator key", () => {
    expect(chooseEndpoint({ baseUrl: "https://evil.example/v1" }, server)).toBeNull();
  });

  test("a custom base URL with its own key is used", () => {
    expect(
      chooseEndpoint({ baseUrl: "https://api.mistral.ai/v1", apiKey: "own", model: "m" }, server),
    ).toEqual({ baseURL: "https://api.mistral.ai/v1", apiKey: "own", model: "m", isCustom: true });
  });

  test("the server's own URL typed in by the tracker may use the server key", () => {
    expect(chooseEndpoint({ baseUrl: "https://llm.operator.example/v1" }, server)).toMatchObject({
      apiKey: "operator-key",
      isCustom: false,
    });
  });

  test("an unsafe custom URL is refused even with a key", () => {
    expect(chooseEndpoint({ baseUrl: "http://pocketbase:8090", apiKey: "own" }, server)).toBeNull();
  });

  test("nothing configured anywhere", () => {
    expect(chooseEndpoint({}, {})).toBeNull();
    expect(chooseEndpoint({}, { baseUrl: "https://x.example" })).toBeNull();
  });

  test("falls back to the default model", () => {
    expect(chooseEndpoint({}, { ...server, model: null })!.model).toBe(DEFAULT_MODEL);
  });
});

describe("unsafeBaseUrlReason", () => {
  test.each(["https://api.openai.com/v1", "https://litellm.example.org", "https://8.8.8.8/v1"])(
    "allows %s",
    (url) => {
      expect(unsafeBaseUrlReason(url)).toBeNull();
    },
  );

  test.each([
    "http://api.openai.com/v1",
    "https://localhost:4000",
    "https://127.0.0.1/v1",
    "https://10.0.0.5",
    "https://172.20.1.1",
    "https://192.168.1.10",
    "https://169.254.169.254/latest/meta-data",
    "https://[::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://pocketbase",
    "https://litellm.internal",
    "https://user:pass@api.example.com",
    "not a url",
  ])("refuses %s", (url) => {
    expect(unsafeBaseUrlReason(url)).not.toBeNull();
  });
});
