import * as Application from "expo-application";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import {
  compareVersions,
  findUpdate,
  getUpdateSource,
  rememberAsked,
  wasAskedToday,
} from "~/lib/updates";

const mockPlay = {
  getInstaller: jest.fn<string | null, []>(),
  check: jest.fn(),
};
jest.mock("expo", () => ({
  ...jest.requireActual("expo"),
  requireOptionalNativeModule: (name: string) => (name === "PlayUpdates" ? mockPlay : null),
}));
jest.mock("expo-application", () => ({
  ApplicationReleaseType: { SIMULATOR: 1, DEVELOPMENT: 3, AD_HOC: 4, APP_STORE: 5 },
  nativeApplicationVersion: "0.1.0",
  nativeBuildVersion: "9",
  getIosApplicationReleaseTypeAsync: jest.fn(),
  getAppleStoreEnvironmentAsync: jest.fn(),
}));
jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageTag: "de-DE", regionCode: "DE" }],
}));

const releaseType = jest.mocked(Application.getIosApplicationReleaseTypeAsync);
const environment = jest.mocked(Application.getAppleStoreEnvironmentAsync);
const { ApplicationReleaseType } = Application;

function onAndroid(installer: string | null) {
  jest.replaceProperty(Platform, "OS", "android");
  mockPlay.getInstaller.mockReturnValue(installer);
}

function onIos(type: Application.ApplicationReleaseType, store: "production" | "sandbox" | null) {
  jest.replaceProperty(Platform, "OS", "ios");
  jest.spyOn(Platform, "Version", "get").mockReturnValue("18.2");
  releaseType.mockResolvedValue(type);
  environment.mockResolvedValue(store);
}

/** Answers each request with the next body; null is an error status. */
function online(...bodies: unknown[]) {
  const urls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string) => {
    urls.push(url);
    const body = bodies.shift();
    return new Response(JSON.stringify(body ?? {}), { status: body ? 200 : 503 });
  }) as never;
  return urls;
}

beforeEach(async () => {
  await SecureStore.deleteItemAsync("carrot-update-asked");
  mockPlay.check.mockReset();
  online();
});
afterEach(() => jest.restoreAllMocks());

test.each([
  ["1.10.0", "1.9.9", 1],
  ["1.0", "1.0.0", 0],
  ["0.1.0", "0.2", -1],
  ["10", "9", 1],
  ["2", "1.9.9", 1],
])("compares %s with %s", (a, b, sign) => {
  expect(Math.sign(compareVersions(a, b))).toBe(sign);
});

describe("Where the app came from", () => {
  test.each([
    ["com.android.vending", "play"],
    ["com.google.android.packageinstaller", "none"],
    [null, "none"],
  ])("Android, installed by %s: %s", async (installer, source) => {
    onAndroid(installer);
    expect(await getUpdateSource()).toBe(source);
  });

  test.each([
    [ApplicationReleaseType.APP_STORE, "production", "app-store"],
    [ApplicationReleaseType.APP_STORE, "sandbox", "testflight"],
    [ApplicationReleaseType.APP_STORE, null, "none"],
    [ApplicationReleaseType.DEVELOPMENT, "sandbox", "none"],
    [ApplicationReleaseType.AD_HOC, "sandbox", "none"],
    [ApplicationReleaseType.SIMULATOR, null, "none"],
  ] as const)("iOS, release type %s in %s: %s", async (type, store, source) => {
    onIos(type, store);
    expect(await getUpdateSource()).toBe(source);
  });
});

describe("Google Play", () => {
  const info = { versionCode: 6, isAvailable: true, isFlexibleAllowed: true, isDownloaded: false };

  test.each([
    ["Google's dialog", {}, "play"],
    ["the store page without the flexible flow", { isFlexibleAllowed: false }, "page"],
    ["the restart after the download", { isAvailable: false, isDownloaded: true }, "restart"],
    ["nothing when up to date", { isAvailable: false }, undefined],
  ])("offers %s", async (_, change, kind) => {
    onAndroid("com.android.vending");
    mockPlay.check.mockResolvedValue({ ...info, ...change });
    expect((await findUpdate())?.kind).toBe(kind);
  });

  it("stays silent when the API fails", async () => {
    onAndroid("com.android.vending");
    mockPlay.check.mockRejectedValue(new Error("API_NOT_AVAILABLE"));
    expect(await findUpdate()).toBeNull();
  });

  it("never asks Google for an APK from elsewhere", async () => {
    onAndroid("com.google.android.packageinstaller");
    expect(await findUpdate()).toBeNull();
    expect(mockPlay.check).not.toHaveBeenCalled();
  });
});

describe("App Store", () => {
  beforeEach(() => onIos(ApplicationReleaseType.APP_STORE, "production"));

  it("offers a newer version of the device's storefront", async () => {
    const urls = online({ results: [{ version: "0.2.0", minimumOsVersion: "16.4" }] });
    expect(await findUpdate()).toMatchObject({ kind: "page", id: "0.2.0" });
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("country=DE");
  });

  it("falls back to the default storefront", async () => {
    online({ results: [] }, { results: [{ version: "0.2.0" }] });
    expect(await findUpdate()).toMatchObject({ id: "0.2.0" });
  });

  test.each([
    ["not published yet", { results: [] }],
    ["the same version", { results: [{ version: "0.1.0" }] }],
    ["an older version", { results: [{ version: "0.0.9" }] }],
    ["a version for a newer iOS", { results: [{ version: "0.2.0", minimumOsVersion: "19.0" }] }],
  ])("offers nothing: %s", async (_, body) => {
    online(body, body);
    expect(await findUpdate()).toBeNull();
  });

  it("stays silent offline", async () => {
    globalThis.fetch = jest.fn(async () => Promise.reject(new TypeError("offline"))) as never;
    expect(await findUpdate()).toBeNull();
  });
});

describe("TestFlight", () => {
  beforeEach(() => onIos(ApplicationReleaseType.APP_STORE, "sandbox"));

  test.each([
    [{ version: "0.1.0", build: "10" }, "0.1.0 (10)"],
    [{ version: "0.2.0", build: "1" }, "0.2.0 (1)"],
    [{ version: "0.1.0", build: "9" }, undefined],
    [{ version: "0.1.0", build: "8" }, undefined],
    [{ version: "0.0.9", build: "99" }, undefined],
    [{}, undefined],
    [null, undefined],
  ])("build 9 reads %j: %s", async (body, id) => {
    const urls = online(body);
    expect((await findUpdate())?.id).toBe(id);
    expect(urls).toEqual(["https://carrot-tracker.hosting.home.mxgi.io/app/testflight.json"]);
  });
});

describe('"Later"', () => {
  const update = { kind: "page", id: "0.2.0", url: "" } as const;
  const now = 1_800_000_000_000;
  const HOUR = 60 * 60_000;

  it("is quiet about that version for a day", async () => {
    expect(await wasAskedToday(update, now)).toBe(false);
    await rememberAsked(update, now);
    expect(await wasAskedToday(update, now + 23 * HOUR)).toBe(true);
    expect(await wasAskedToday(update, now + 24 * HOUR)).toBe(false);
  });

  it("does not hold back a newer version", async () => {
    await rememberAsked(update, now);
    expect(await wasAskedToday({ ...update, id: "0.3.0" }, now)).toBe(false);
  });

  it("survives a clock that was set back", async () => {
    await rememberAsked(update, now);
    expect(await wasAskedToday(update, now - HOUR)).toBe(false);
  });

  it("applies to what the check finds", async () => {
    onIos(ApplicationReleaseType.APP_STORE, "production");
    await rememberAsked(update);
    online({ results: [{ version: "0.2.0" }] });
    expect(await findUpdate()).toBeNull();
  });
});
