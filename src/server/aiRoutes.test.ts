/**
 * The AI settings routes that call a provider: /api/models and
 * /api/ai/test-connection, with PocketBase, the settings and fetch mocked.
 */
import type { APIContext, APIRoute } from "astro";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const env = vi.hoisted(() => ({
  LITELLM_BASE_URL: "https://litellm.example/v1",
  LITELLM_API_KEY: "server-ll-key",
  LITELLM_MODEL: "gpt-x",
  TYPESAFE_API_KEY: undefined as string | undefined,
  TYPESAFE_MODEL: "jev-latest",
  TYPESAFE_BASE_URL: "https://api.typesafe.ai",
}));
const settings = vi.hoisted(() => ({ getAiConfig: vi.fn() }));
const membership = vi.hoisted(() => ({ isOwner: true }));

vi.mock("@/server/env", () => ({ env }));
vi.mock("@/server/db/pb", () => ({ getAdminPb: async () => ({}) }));
vi.mock("@/server/repositories/trackerSettings", () => settings);
vi.mock("@/server/auth", async () => {
  const { forbidden } = await import("@/server/http");
  return {
    requireUser: () => ({ id: "u".repeat(15) }),
    getTrackerId: () => "t".repeat(15),
    requireMembership: async (_pb: unknown, _t: string, _u: string, o: { owner?: boolean }) => {
      if (o?.owner && !membership.isOwner) throw forbidden();
    },
  };
});

const models = await import("@/pages/api/models");
const testConnection = await import("@/pages/api/ai/test-connection");

function stored(o: { jevKey?: string; llKey?: string; baseUrl?: string } = {}) {
  settings.getAiConfig.mockResolvedValue({
    enabled: true,
    provider: "auto",
    customInstructions: null,
    litellm: { baseUrl: o.baseUrl ?? null, apiKey: o.llKey ?? null, model: null },
    jev: { apiKey: o.jevKey ?? null, model: null },
  });
}

async function call(route: APIRoute, query: string, body?: unknown) {
  const url = new URL(`http://test.local/api${query}`);
  const request = new Request(url, {
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await route({ url, request, locals: {}, cookies: {} } as unknown as APIContext);
  return { status: res.status, body: (await res.json()) as { data: Record<string, unknown> } };
}

const fetchMock = vi.fn();
const answer = (status: number, payload: unknown) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(payload), { status }));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  membership.isOwner = true;
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("GET /api/models?provider=jev", () => {
  test("lists Jev's models with the tracker's own key", async () => {
    stored({ jevKey: "own-jev-key" });
    answer(200, { data: [{ id: "jev-latest" }, { id: "jev-1" }] });
    const res = await call(models.GET, "?provider=jev");
    expect(res.body.data).toEqual({ models: ["jev-1", "jev-latest"], error: null });
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe("https://api.typesafe.ai/v1/models");
    expect(init.headers).toEqual({ Authorization: "Bearer own-jev-key" });
  });

  test("without any Jev key: no request, the reason inline", async () => {
    stored();
    const res = await call(models.GET, "?provider=jev");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.body.data).toMatchObject({ models: [], error: expect.stringMatching(/Jev/) });
  });

  test("a rejected key is reported without the key", async () => {
    stored({ jevKey: "own-jev-key" });
    answer(401, { error: "bad key own-jev-key" });
    const res = await call(models.GET, "?provider=jev");
    expect(res.body.data).toEqual({ models: [], error: "The API key was rejected." });
    expect(JSON.stringify(res.body)).not.toContain("own-jev-key");
  });

  test("LiteLLM stays the default provider", async () => {
    stored();
    answer(200, { data: [{ id: "gpt-x" }] });
    await call(models.GET, "");
    expect(fetchMock.mock.calls[0]![0]).toBe("https://litellm.example/v1/models");
  });

  test("owners only", async () => {
    membership.isOwner = false;
    stored({ jevKey: "own-jev-key" });
    expect((await call(models.GET, "?provider=jev")).status).toBe(403);
  });
});

describe("POST /api/ai/test-connection", () => {
  test("ok with the latency, and the stored key when the field is empty", async () => {
    stored({ jevKey: "own-jev-key" });
    answer(200, { data: [{ id: "jev-latest" }] });
    const res = await call(testConnection.POST, "", { provider: "jev", apiKey: "" });
    expect(res.body.data).toMatchObject({ ok: true, message: expect.stringMatching(/Connected/) });
    expect(typeof res.body.data.latencyMs).toBe("number");
    const [, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(init.headers).toEqual({ Authorization: "Bearer own-jev-key" });
  });

  test("tests the form's unsaved key and model", async () => {
    stored();
    answer(200, { data: [{ id: "gpt-x" }] });
    const res = await call(testConnection.POST, "", {
      provider: "litellm",
      apiKey: "typed-key",
      model: "gpt-y",
    });
    const [, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(init.headers).toEqual({ Authorization: "Bearer typed-key" });
    expect(res.body.data).toMatchObject({ ok: true, message: expect.stringMatching(/gpt-y/) });
  });

  test("never sends the operator's key to a custom base URL", async () => {
    stored();
    const res = await call(testConnection.POST, "", {
      provider: "litellm",
      baseUrl: "https://evil.example/v1",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.body.data).toMatchObject({
      ok: false,
      message: expect.stringMatching(/own API key/),
    });
  });

  test("a network failure is an inline error", async () => {
    stored({ jevKey: "own-jev-key" });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const res = await call(testConnection.POST, "", { provider: "jev" });
    expect(res.body.data).toEqual({
      ok: false,
      latencyMs: null,
      message: "Could not reach the provider.",
    });
  });

  test("owners only", async () => {
    membership.isOwner = false;
    stored({ jevKey: "own-jev-key" });
    expect((await call(testConnection.POST, "", { provider: "jev" })).status).toBe(403);
  });
});
