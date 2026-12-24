/**
 * Finds a newer version for the way this copy was installed (docs/app-updates.md). The logic is
 * shared with our other apps in @mxgi/app-kit. The numbers of TestFlight come from our own server.
 */
import { createAppUpdater } from "@mxgi/app-kit/native";

import { secureStorage } from "./secureStorage";
import { DEFAULT_SERVER_URL } from "./session";

export const updater = createAppUpdater({
  feedUrl: `${DEFAULT_SERVER_URL}/app/updates.json`,
  homeCountry: "AT",
  storage: secureStorage,
  storageKey: "carrot-update-asked",
});
