/**
 * The light/dark/system choice, as the web's theme toggle offers it. Uniwind
 * switches the CSS variables; the choice is kept on the device.
 */
import * as SecureStore from "expo-secure-store";
import { Uniwind } from "uniwind";

import type { ThemePreference } from "@/lib/theme";

const STORAGE_KEY = "carrot-theme";

export async function restoreThemePreference(): Promise<ThemePreference> {
  const stored = await SecureStore.getItemAsync(STORAGE_KEY).catch(() => null);
  const preference: ThemePreference = stored === "light" || stored === "dark" ? stored : "system";
  Uniwind.setTheme(preference);
  return preference;
}

export function setThemePreference(preference: ThemePreference) {
  Uniwind.setTheme(preference);
  SecureStore.setItemAsync(STORAGE_KEY, preference).catch(() => {});
}
