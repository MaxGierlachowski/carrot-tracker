import { beforeEach, expect, it, vi } from "vitest";

const answer = vi.fn<() => Promise<Response>>();
const MINUTE = 60_000;
const feed = {
  id: "io.mxgi.carrottracker",
  appId: "6850352895",
  testflight: {
    ios: { version: "0.1.0", build: "6", minOs: "16.4", expires: "2027-03-20T08:00:00-08:00" },
  },
};

/** A fresh server each time, since the module remembers the last build. */
async function start() {
  vi.resetModules();
  return (await import("./updateFeed")).updateFeed;
}

beforeEach(() => {
  answer.mockReset();
  vi.stubGlobal("fetch", answer);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("passes the announced build on and asks GitHub every five minutes at most", async () => {
  const newest = await start();
  answer.mockImplementation(async () => Response.json(feed));
  const now = Date.now();
  expect(await newest(now)).toEqual(feed);
  await newest(now + 4 * MINUTE);
  expect(answer).toHaveBeenCalledTimes(1);
  await newest(now + 6 * MINUTE);
  expect(answer).toHaveBeenCalledTimes(2);
});

it("knows none before the first announcement", async () => {
  const newest = await start();
  answer.mockResolvedValue(new Response("404: Not Found", { status: 404 }));
  expect(await newest()).toBeNull();
});

it("keeps the last build when GitHub fails or answers nonsense", async () => {
  const newest = await start();
  const now = Date.now();
  answer.mockResolvedValueOnce(Response.json(feed));
  await newest(now);
  answer.mockRejectedValueOnce(new Error("offline"));
  expect(await newest(now + 6 * MINUTE)).toEqual(feed);
  answer.mockResolvedValueOnce(Response.json({ ...feed, id: "another.app" }));
  expect(await newest(now + 12 * MINUTE)).toEqual(feed);
});
