/**
 * The language choice, as the web's user menu offers it: English, German or
 * whatever the device uses. The choice is kept on the device.
 */
import { getLocales } from "expo-localization";
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

import {
  isLanguage,
  type Language,
  type LanguagePreference,
  matchLanguage,
  setLanguageSource,
} from "@/lib/i18n";

const STORAGE_KEY = "carrot-language";

let preference: LanguagePreference = "system";
const listeners = new Set<() => void>();

function currentLanguage(): Language {
  if (preference !== "system") return preference;
  return matchLanguage(getLocales().map((locale) => locale.languageTag));
}

setLanguageSource(currentLanguage);

function update(next: LanguagePreference) {
  preference = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function restoreLanguagePreference() {
  const stored = await SecureStore.getItemAsync(STORAGE_KEY).catch(() => null);
  if (isLanguage(stored)) update(stored);
}

export function setLanguagePreference(next: LanguagePreference) {
  update(next);
  SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
}

export function useLanguagePreference(): LanguagePreference {
  return useSyncExternalStore(subscribe, () => preference);
}

/** The language on screen. Keying the navigator with it redraws every text on a change. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, currentLanguage);
}
