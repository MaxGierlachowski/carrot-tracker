import { useEffect, useState } from "react";

import { isLanguage, LANGUAGE_COOKIE, type LanguagePreference } from "@/lib/i18n";

const year = 365 * 24 * 60 * 60;

function storedPreference(): LanguagePreference {
  const value = document.cookie.match(new RegExp(`(?:^|; )${LANGUAGE_COOKIE}=(\\w+)`))?.[1];
  return isLanguage(value) ? value : "system";
}

/** The language choice. It lives in a cookie, since the server renders the pages. */
export function useLanguagePreference() {
  const [language, setLanguage] = useState<LanguagePreference>("system");
  useEffect(() => setLanguage(storedPreference()), []);

  const change = (next: LanguagePreference) => {
    const maxAge = next === "system" ? 0 : year;
    document.cookie = `${LANGUAGE_COOKIE}=${next}; path=/; max-age=${maxAge}; samesite=lax`;
    window.location.reload();
  };
  return [language, change] as const;
}
