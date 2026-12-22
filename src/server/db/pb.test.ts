import { beforeEach, describe, expect, it, vi } from "vitest";

import * as apiTokens from "../repositories/apiTokens";
import type * as Pb from "./pb";

vi.mock("../env", () => ({
  env: {
    POCKETBASE_URL: "http://pocketbase.test",
    POCKETBASE_ADMIN_EMAIL: "admin@example.test",
    POCKETBASE_ADMIN_PASSWORD: "secret",
  },
}));

const TOKEN = `ct_${"a".repeat(43)}`;

/** PocketBase in memory: a restart ends every session, as the container's `superuser upsert` does. */
const server = {
  boot: 0,
  logins: 0,
  creates: 0,
  restart: () => void server.boot++,
};

/** Shaped like PocketBase's token and not expired, so only the server knows that it is outdated. */
const jwt = (boot: number) =>
  ["{}", JSON.stringify({ boot, exp: 9_999_999_999 }), ""].map((part) => btoa(part)).join(".");

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const refused = (status: number) => answer(status, { status, message: "Refused", data: {} });

async function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const { pathname } = new URL(String(input));
  const session = { token: jwt(server.boot), record: { id: "admin" } };
  if (pathname.endsWith("/auth-with-password")) {
    server.logins++;
    return answer(200, session);
  }

  const isAdmin = new Headers(init?.headers).get("Authorization") === session.token;
  if (pathname.endsWith("/auth-refresh")) return isAdmin ? answer(200, session) : refused(401);
  if (pathname.includes("/api_tokens/")) {
    if (!isAdmin) return refused(400);
    const token = { id: "t1", user: "u1", tracker: "tr1", last_used: "" };
    return answer(200, { items: [token], totalItems: 1 });
  }
  if (pathname.includes("/merchants/")) {
    server.creates++;
    const data = { key: { code: "validation_not_unique" } };
    return isAdmin ? answer(400, { status: 400, data }) : refused(403);
  }
  // Rules hide a guest's rows instead of refusing the request.
  return answer(200, { items: isAdmin ? [{ id: "tr1" }] : [], totalItems: isAdmin ? 1 : 0 });
}

describe("getAdminPb", () => {
  let getAdminPb: typeof Pb.getAdminPb;

  beforeEach(async () => {
    Object.assign(server, { boot: 0, logins: 0, creates: 0 });
    vi.stubGlobal("fetch", fakeFetch);
    vi.resetModules();
    ({ getAdminPb } = await import("./pb"));
  });

  it("signs in once and keeps the session", async () => {
    await getAdminPb();
    await getAdminPb();
    expect(server.logins).toBe(1);
  });

  it("finds an access token after PocketBase restarted", async () => {
    await getAdminPb();
    server.restart();
    const found = await apiTokens.findByPlaintext(await getAdminPb(), TOKEN);
    expect(found?.userId).toBe("u1");
    expect(server.logins).toBe(2);
  });

  it("repeats a request that a restart interrupted", async () => {
    const pb = await getAdminPb();
    server.restart();
    const found = await apiTokens.findByPlaintext(pb, TOKEN);
    expect(found?.userId).toBe("u1");
    expect(server.logins).toBe(2);
  });

  it("does not take a guest's empty list for the answer after a restart", async () => {
    await getAdminPb();
    server.restart();
    const page = await (await getAdminPb()).collection("trackers").getList();
    expect(page.items).toHaveLength(1);
  });

  it("repeats a rejected request only once", async () => {
    const pb = await getAdminPb();
    server.restart();
    await expect(pb.collection("merchants").create({ key: "a" })).rejects.toMatchObject({
      status: 400,
    });
    expect(server.creates).toBe(2);
  });

  it("does not repeat a duplicate", async () => {
    const pb = await getAdminPb();
    await expect(pb.collection("merchants").create({ key: "a" })).rejects.toMatchObject({
      status: 400,
    });
    expect(server.creates).toBe(1);
    expect(server.logins).toBe(1);
  });
});
