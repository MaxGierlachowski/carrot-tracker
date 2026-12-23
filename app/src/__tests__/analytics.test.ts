import * as SecureStore from "expo-secure-store";

import type * as Analytics from "~/lib/analytics";
import type * as Session from "~/lib/session";

jest.mock("expo-crypto", () => ({
  randomUUID: () => jest.requireActual("node:crypto").randomUUID(),
}));

// Each test loads the module afresh with its Expo imports; the first load is slow on a cold cache.
jest.setTimeout(30_000);

const API = "https://analytics.example/api";
const settle = () => new Promise((done) => setTimeout(done, 0));

const answer = (status: number) => ({ status }) as Response;
const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body as string).payload);

/** The module as a build with (or without) an analytics server loads it. */
async function load(isConfigured = true): Promise<typeof Analytics & typeof Session> {
  if (isConfigured) {
    process.env.EXPO_PUBLIC_ANALYTICS_URL = API;
    process.env.EXPO_PUBLIC_ANALYTICS_SECRET = "write-only";
  } else {
    delete process.env.EXPO_PUBLIC_ANALYTICS_URL;
    delete process.env.EXPO_PUBLIC_ANALYTICS_SECRET;
  }
  let module!: typeof Analytics & typeof Session;
  jest.isolateModules(() => {
    module = { ...jest.requireActual("~/lib/analytics"), ...jest.requireActual("~/lib/session") };
  });
  globalThis.fetch = fetchMock as never;
  await module.restoreAnalytics();
  return module;
}

beforeEach(async () => {
  fetchMock.mockReset().mockResolvedValue(answer(200));
  await SecureStore.deleteItemAsync("carrot-analytics");
});

test("sends nothing before the user agrees, then everything in order under a random id", async () => {
  const { getAnalytics, pendingAnalytics, setAnalyticsConsent, track } = await load();
  track("app_installed");
  track("bank_connection_started");
  await settle();
  expect(fetchMock).not.toHaveBeenCalled();

  setAnalyticsConsent(true);
  await settle();
  const { id } = getAnalytics();
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  expect(pendingAnalytics()).toEqual([]);
  expect(sent().map((e) => [e.name, e.profileId])).toEqual([
    ["app_installed", id],
    ["bank_connection_started", id],
  ]);
  expect(sent()[1].properties).toMatchObject({ __deviceId: id, __ip: "127.0.0.1" });
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe(`${API}/track`);
  expect(init.headers).toMatchObject({
    "openpanel-client-id": expect.any(String),
    "openpanel-client-secret": "write-only",
  });
});

test("a no drops what was collected and stops tracking; the id is gone after a withdrawal", async () => {
  const { getAnalytics, pendingAnalytics, setAnalyticsConsent, track } = await load();
  track("app_installed");
  setAnalyticsConsent(false);
  track("app_opened");
  await settle();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(pendingAnalytics()).toEqual([]);

  setAnalyticsConsent(true);
  const first = getAnalytics().id;
  setAnalyticsConsent(false);
  expect(getAnalytics().id).toBeNull();
  setAnalyticsConsent(true);
  expect(getAnalytics().id).not.toBe(first);
});

test("remembers the answer and the id across restarts", async () => {
  const first = await load();
  first.setAnalyticsConsent(true);
  await settle();
  const { id } = first.getAnalytics();

  const second = await load();
  expect(second.getAnalytics()).toMatchObject({ consent: true, id, isLoaded: true });
});

test("keeps events while offline or the server is down, drops refused ones", async () => {
  const { flushAnalytics, pendingAnalytics, setAnalyticsConsent, track } = await load();
  setAnalyticsConsent(true);
  fetchMock.mockRejectedValueOnce(new Error("offline"));
  track("app_opened");
  await settle();
  expect(pendingAnalytics()).toHaveLength(1);

  fetchMock.mockResolvedValueOnce(answer(503));
  await flushAnalytics();
  expect(pendingAnalytics()).toHaveLength(1);

  fetchMock.mockResolvedValueOnce(answer(400));
  await flushAnalytics();
  expect(pendingAnalytics()).toEqual([]);
});

test("the demo tracks nothing, as it promises", async () => {
  const { pendingAnalytics, session, setAnalyticsConsent, track } = await load();
  setAnalyticsConsent(true);
  session.startDemo();
  track("screen_view", { __path: "/" });
  await settle();
  expect(fetchMock).not.toHaveBeenCalled();
  expect(pendingAnalytics()).toEqual([]);
});

test("builds without an analytics server track nothing", async () => {
  const { analyticsAvailable, pendingAnalytics, setAnalyticsConsent, track } = await load(false);
  setAnalyticsConsent(true);
  track("app_opened");
  await settle();
  expect(analyticsAvailable).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
  expect(pendingAnalytics()).toEqual([]);
});
