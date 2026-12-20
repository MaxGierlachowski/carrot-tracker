/**
 * The light/dark/system choice. The inline script in BaseLayout applies it
 * before first paint and shares the storage key and the theme-color values;
 * keep the two in step.
 */
import { themeColors } from "@/lib/design/tokens";

export type ThemePreference = "light" | "dark" | "system";

const storageKey = "theme";

export function getThemePreference(): ThemePreference {
  if (typeof window === "undefined") return "system";
  try {
    const stored = localStorage.getItem(storageKey);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(preference: ThemePreference = getThemePreference()): void {
  const isDark =
    preference === "dark" ||
    (preference === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", isDark);
  document
    .getElementById("theme-color-meta")
    ?.setAttribute("content", isDark ? themeColors.dark : themeColors.light);
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    if (preference === "system") localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, preference);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  applyTheme(preference);
}
