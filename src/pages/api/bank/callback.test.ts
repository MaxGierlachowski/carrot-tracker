import type { APIContext } from "astro";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db/pb", () => ({ getAdminPb: vi.fn(async () => ({})) }));
vi.mock("@/server/services/banking/finishConnection", () => ({
  APP_STATE_PREFIX: "app-",
  APP_RETURN_URL: "carrottracker://bank-callback",
  finishConnection: vi.fn(async () => ({ outcome: "connected", connectionId: "c1" })),
}));

const { GET } = await import("./callback");

function call(query: string, user: { id: string } | null = null) {
  const url = new URL(`https://tracker.example.com/api/bank/callback${query}`);
  const context = {
    url,
    request: new Request(url),
    locals: { user },
    redirect: (location: string) =>
      new Response(null, { status: 302, headers: { Location: location } }),
  } as unknown as APIContext;
  return GET(context) as Promise<Response>;
}

const appState = `app-${"a".repeat(48)}`;
const webState = "b".repeat(48);

describe("GET /api/bank/callback", () => {
  it("hands a connection started in the app on to the app, without a browser session", async () => {
    const response = await call(`?state=${appState}&code=xyz`);
    expect(response.headers.get("Location")).toBe(
      `carrottracker://bank-callback?state=${appState}&code=xyz`,
    );
  });

  it("sends a signed-out browser to sign in first", async () => {
    const response = await call(`?state=${webState}&code=xyz`);
    expect(response.headers.get("Location")).toMatch(/^\/\?returnTo=/);
  });

  it("finishes a web connection and returns to the settings", async () => {
    const response = await call(`?state=${webState}&code=xyz`, { id: "u1" });
    expect(response.headers.get("Location")).toBe(
      "/dashboard/settings?tab=integrations&bank=connected&connection=c1",
    );
  });
});
