/**
 * Finds a newer version for the way this copy was installed (docs/app-updates.md):
 *
 * - Google Play: Google's In-App Updates API (modules/play-updates).
 * - App Store: Apple's public lookup.
 * - TestFlight: a small file on our own server that the iOS workflow keeps up to date.
 * - Anything else (GitHub APK, development, simulator): no check at all.
 */
import { requireOptionalNativeModule } from "expo";
import * as Application from "expo-application";
import { getLocales } from "expo-localization";
import * as SecureStore from "expo-secure-store";
import { Linking, Platform } from "react-native";

import { DEFAULT_SERVER_URL } from "./session";

const PACKAGE = "io.mxgi.carrottracker";
const APP_STORE_ID = "6850352895";
const PLAY_INSTALLER = "com.android.vending";

const PLAY_PAGE = `market://details?id=${PACKAGE}`;
const APP_STORE_PAGE = `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`;
const TESTFLIGHT_PAGE = `itms-beta://beta.itunes.apple.com/v1/app/${APP_STORE_ID}`;
const TESTFLIGHT_FILE = `${DEFAULT_SERVER_URL}/app/testflight.json`;

const STORAGE_KEY = "carrot-update-asked";
const DAY_MS = 24 * 60 * 60_000;
const TIMEOUT_MS = 10_000;

interface PlayUpdates {
  getInstaller(): string | null;
  check(): Promise<{
    versionCode: number;
    isAvailable: boolean;
    isFlexibleAllowed: boolean;
    isDownloaded: boolean;
  }>;
  start(): Promise<"accepted" | "declined" | "failed">;
  restart(): Promise<void>;
  addListener(event: "downloaded", listener: () => void): { remove(): void };
}

/** Android only; null elsewhere and in the tests. */
const play = () => requireOptionalNativeModule<PlayUpdates>("PlayUpdates");

export type UpdateSource = "play" | "app-store" | "testflight" | "none";

export interface AppUpdate {
  /** Google's own dialog, the restart after its download, or our dialog that opens `url`. */
  kind: "play" | "restart" | "page";
  /** The version, to remember that it was asked about. */
  id: string;
  url: string;
}

export async function getUpdateSource(): Promise<UpdateSource> {
  if (Platform.OS === "android") {
    return play()?.getInstaller() === PLAY_INSTALLER ? "play" : "none";
  }
  if (Platform.OS !== "ios") return "none";
  // Development and ad hoc builds run in the sandbox too, but carry a provisioning profile.
  const type = await Application.getIosApplicationReleaseTypeAsync();
  if (type !== Application.ApplicationReleaseType.APP_STORE) return "none";
  const environment = await Application.getAppleStoreEnvironmentAsync();
  if (environment === "production") return "app-store";
  return environment === "sandbox" ? "testflight" : "none";
}

/** Above 0 when `a` is newer. Compares the numbers between the dots: 1.10 > 1.9, 1.0 = 1.0.0. */
export function compareVersions(a: string, b: string): number {
  const [left, right] = [a, b].map((version) =>
    version.split(".").map((n) => parseInt(n, 10) || 0),
  );
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

async function getJson(url: string): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: "no-store", signal: abort.signal });
    return response.ok ? await response.json() : null;
  } finally {
    clearTimeout(timer);
  }
}

const installed = () => ({
  version: Application.nativeApplicationVersion ?? "0",
  build: Application.nativeBuildVersion ?? "0",
});

async function findPlayUpdate(): Promise<AppUpdate | null> {
  const info = await play()?.check();
  if (!info) return null;
  const id = String(info.versionCode);
  if (info.isDownloaded) return restartUpdate;
  if (!info.isAvailable) return null;
  return { kind: info.isFlexibleAllowed ? "play" : "page", id, url: PLAY_PAGE };
}

interface Listing {
  version?: string;
  minimumOsVersion?: string;
}

/** The storefront follows the device's country; an app missing there may be in the default one. */
async function findListing(): Promise<Listing | undefined> {
  const country = getLocales()[0]?.regionCode;
  const lookup = `https://itunes.apple.com/lookup?bundleId=${PACKAGE}`;
  for (const url of country ? [`${lookup}&country=${country}`, lookup] : [lookup]) {
    const answer = (await getJson(url)) as { results?: Listing[] } | null;
    if (answer?.results?.[0]) return answer.results[0];
  }
}

async function findAppStoreUpdate(): Promise<AppUpdate | null> {
  const listing = await findListing();
  if (!listing?.version || compareVersions(listing.version, installed().version) <= 0) return null;
  // The App Store would refuse it on this iOS version.
  if (compareVersions(listing.minimumOsVersion ?? "0", String(Platform.Version)) > 0) return null;
  return { kind: "page", id: listing.version, url: APP_STORE_PAGE };
}

async function findTestFlightUpdate(): Promise<AppUpdate | null> {
  const newest = (await getJson(TESTFLIGHT_FILE)) as { version?: string; build?: string } | null;
  if (!newest?.version || !newest.build) return null;
  const { version, build } = installed();
  const difference =
    compareVersions(newest.version, version) || compareVersions(newest.build, build);
  if (difference <= 0) return null;
  return { kind: "page", id: `${newest.version} (${newest.build})`, url: TESTFLIGHT_PAGE };
}

/** Google's download is done; only the restart is missing. */
export const restartUpdate: AppUpdate = { kind: "restart", id: "restart", url: PLAY_PAGE };

/** The update to offer now, or null: none, asked about within a day, offline or any error. */
export async function findUpdate(): Promise<AppUpdate | null> {
  try {
    const source = await getUpdateSource();
    const find = {
      play: findPlayUpdate,
      "app-store": findAppStoreUpdate,
      testflight: findTestFlightUpdate,
      none: async () => null,
    }[source];
    const update = await find();
    return update && !(await wasAskedToday(update)) ? update : null;
  } catch {
    return null;
  }
}

/** Whether this very version was offered less than a day ago. A newer one may be offered at once. */
export async function wasAskedToday({ id }: AppUpdate, now = Date.now()): Promise<boolean> {
  const stored = await SecureStore.getItemAsync(STORAGE_KEY);
  if (!stored) return false;
  const asked = JSON.parse(stored) as { id: string; at: number };
  // A clock that was set back must not silence it for longer.
  return asked.id === id && now >= asked.at && now - asked.at < DAY_MS;
}

/** Kept when the question appears, whatever the answer, so one version asks once a day at most. */
export async function rememberAsked({ id }: AppUpdate, now = Date.now()) {
  await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify({ id, at: now })).catch(() => {});
}

/** Google's dialog. False when it could not be shown. */
export async function startPlayUpdate(): Promise<boolean> {
  const result = await play()
    ?.start()
    .catch(() => "failed" as const);
  return result === "accepted" || result === "declined";
}

export const restartToUpdate = () =>
  play()
    ?.restart()
    .catch(() => {});

export function onPlayDownload(listener: () => void): () => void {
  const subscription = play()?.addListener("downloaded", listener);
  return () => subscription?.remove();
}

export const openUpdatePage = ({ url }: AppUpdate) => Linking.openURL(url).catch(() => {});
