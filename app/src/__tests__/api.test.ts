import { api } from "~/lib/api";
import { session } from "~/lib/session";

function respond(status: number, body: unknown, setCookie?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (setCookie) headers.set("set-cookie", setCookie);
  const fetchMock = jest.fn(async () => new Response(JSON.stringify(body), { status, headers }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

beforeEach(async () => {
  await session.load();
  session.setServerUrl("https://tracker.example.com/");
  session.signOut();
});

describe("the app's API client", () => {
  it("keeps the session the server starts at sign in", async () => {
    respond(
      200,
      { user: { id: "u1" } },
      "pb_auth=tok1; Path=/; HttpOnly, current_tracker_id=t1; Path=/",
    );
    await api.post("/api/auth/login", { email: "a@b.c", password: "x" });
    expect(session.get().jar).toEqual({ pb_auth: "tok1", current_tracker_id: "t1" });
    expect(session.isSignedIn()).toBe(true);
  });

  it("sends the cookies, its origin and no platform cookies", async () => {
    session.applyCookies({ pb_auth: "tok1", current_tracker_id: "t1" });
    const fetchMock = respond(200, { data: [] });
    await api.delete("/api/transactions/abc");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://tracker.example.com/api/transactions/abc",
      expect.objectContaining({
        method: "DELETE",
        credentials: "omit",
        headers: {
          Origin: "https://tracker.example.com",
          "Accept-Language": "en",
          Cookie: "pb_auth=tok1; current_tracker_id=t1",
        },
      }),
    );
  });

  it("takes the refreshed token the server slides forward", async () => {
    session.applyCookies({ pb_auth: "tok1" });
    respond(200, { data: {} }, "pb_auth=tok2; Path=/");
    await api.get("/api/summary");
    expect(session.get().jar.pb_auth).toBe("tok2");
  });

  it("signs out when the session is no longer accepted", async () => {
    session.applyCookies({ pb_auth: "expired" });
    respond(401, { error: "Unauthorized" });
    await expect(api.get("/api/summary")).rejects.toMatchObject({ status: 401 });
    expect(session.isSignedIn()).toBe(false);
  });
});
