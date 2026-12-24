import { beforeEach, expect, it, vi } from "vitest";

const answer = vi.fn<() => Promise<Response>>();
const MINUTE = 60_000;

/** A fresh server each time, since the module remembers the last build. */
async function start() {
  vi.resetModules();
  return (await import("./testflight")).newestTestFlightBuild;
}

beforeEach(() => {
  answer.mockReset();
  vi.stubGlobal("fetch", answer);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("passes the announced build on and asks GitHub every five minutes at most", async () => {
  const newest = await start();
  answer.mockImplementation(async () => Response.json({ version: "0.1.0", build: "6" }));
  const now = Date.now();
  expect(await newest(now)).toEqual({ version: "0.1.0", build: "6" });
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
  answer.mockResolvedValueOnce(Response.json({ version: "0.1.0", build: "6" }));
  await newest(now);
  answer.mockRejectedValueOnce(new Error("offline"));
  expect(await newest(now + 6 * MINUTE)).toEqual({ version: "0.1.0", build: "6" });
  answer.mockResolvedValueOnce(Response.json({ build: "<b>" }));
  expect(await newest(now + 12 * MINUTE)).toEqual({ version: "0.1.0", build: "6" });
});
