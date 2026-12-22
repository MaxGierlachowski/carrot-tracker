/**
 * The language of the request being answered. `t()` reads it from here on the
 * server, where requests in different languages overlap.
 */
import { AsyncLocalStorage } from "node:async_hooks";

import { isLanguage, type Language, parseAcceptLanguage, setLanguageSource } from "@/lib/i18n";

const current = new AsyncLocalStorage<Language>();

setLanguageSource(() => current.getStore());

/** The chosen language, else the browser's. Claude's tools are always in English. */
export function requestLanguage(
  pathname: string,
  chosen: string | undefined,
  header: string | null,
): Language {
  if (pathname.startsWith("/api/mcp")) return "en";
  return isLanguage(chosen) ? chosen : parseAcceptLanguage(header);
}

/** Runs something outside a request, such as an email, in `language`. */
export const inLanguage = <T>(language: Language, run: () => T): T => current.run(language, run);

/**
 * Answers a request in `language`. Astro renders a page while its body is
 * read, which happens after the middleware returned, so the HTML is read here
 * where the language is still known.
 */
export function respondIn(language: Language, respond: () => Promise<Response>): Promise<Response> {
  return current.run(language, async () => {
    const response = await respond();
    if (!response.headers.get("Content-Type")?.startsWith("text/html")) return response;
    const { status, statusText, headers } = response;
    return new Response(await response.text(), { status, statusText, headers });
  });
}
