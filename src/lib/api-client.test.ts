import { afterEach, describe, expect, it, vi } from "vitest";

import { api, ApiError } from "./api-client";

function respondWith(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("api client response handling", () => {
  it("unwraps a response whose only key is data", async () => {
    respondWith({ data: [{ id: "a" }, { id: "b" }] });
    await expect(api.get("/api/accounts")).resolves.toEqual([{ id: "a" }, { id: "b" }]);
  });

  /**
   * Some routes put pagination or context beside the payload. Unwrapping those
   * would hand the caller the inner array and silently drop everything else,
   * which is invisible until a component reads one of the dropped fields.
   */
  it("keeps the whole body when data has siblings", async () => {
    respondWith({ data: [{ id: "t1" }], currentTrackerId: "t1" });
    await expect(api.get("/api/trackers")).resolves.toEqual({
      data: [{ id: "t1" }],
      currentTrackerId: "t1",
    });
  });

  it("keeps pagination alongside the rows", async () => {
    respondWith({
      data: [{ id: "x" }],
      total: 42,
      page: 1,
      perPage: 20,
      transferPairs: [],
      aiEnabled: true,
    });
    const page = await api.get<{ data: unknown[]; total: number; aiEnabled: boolean }>(
      "/api/transactions",
    );
    expect(page.data).toHaveLength(1);
    expect(page.total).toBe(42);
    expect(page.aiEnabled).toBe(true);
  });

  it("returns a bare body unchanged", async () => {
    respondWith({ message: "ok" });
    await expect(api.get("/api/auth/signup")).resolves.toEqual({ message: "ok" });
  });

  it("raises ApiError carrying the server's message and code", async () => {
    respondWith({ error: "No tracker selected", code: "no_tracker" }, 400);
    await expect(api.get("/api/accounts")).rejects.toMatchObject({
      status: 400,
      message: "No tracker selected",
      code: "no_tracker",
    });
  });

  it("reports an unreachable server rather than throwing a raw network error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const err = await api.get("/api/accounts").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(0);
  });
});
