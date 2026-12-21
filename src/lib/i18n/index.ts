/**
 * Translations, shared by the web, the server and the native app.
 *
 * The English text is the key: `t("Save changes")` stays readable where it is
 * used, and `de.ts` maps it to German. A test fails when a text has no German
 * entry, so neither platform can ship one that is missing.
 */
import { de } from "./de";

export const languages = ["en", "de"] as const;
export type Language = (typeof languages)[number];

/** `system` follows the browser or the device. */
export type LanguagePreference = Language | "system";

/** The cookie holding the choice on the web; without it the browser decides. */
export const LANGUAGE_COOKIE = "language";

export function isLanguage(value: unknown): value is Language {
  return languages.some((language) => language === value);
}

/** `de-AT` -> `de`; the first supported one of a list, English when none is. */
export function matchLanguage(tags: readonly string[]): Language {
  return tags.map((tag) => tag.trim().slice(0, 2).toLowerCase()).find(isLanguage) ?? "en";
}

/** Reads an `Accept-Language` header, which browsers send most wanted first. */
export function parseAcceptLanguage(header: string | null | undefined): Language {
  return matchLanguage((header ?? "").split(",").map((part) => part.split(";")[0] ?? ""));
}

/** In the browser the server has already written the language on `<html>`. */
let source: () => string | undefined = () =>
  (globalThis as { document?: { documentElement?: { lang?: string } } }).document?.documentElement
    ?.lang;

/** The server reads it per request, the native app from its own setting. */
export function setLanguageSource(next: () => string | undefined) {
  source = next;
}

export function getLanguage(): Language {
  const language = source();
  return isLanguage(language) ? language : "en";
}

declare const untranslated: unique symbol;
/** A text marked with `msg()`. Not a string to TypeScript, so it cannot be shown without `t()`. */
export interface Message {
  readonly [untranslated]: true;
}

/**
 * Marks a text in a module constant. Constants are created once, before the
 * language is known, so the text is translated where it is used: `t(label)`.
 */
export function msg(text: string): Message {
  return text as unknown as Message;
}

type Params = Record<string, string | number | null | undefined>;

const german = new Map(Object.entries(de));

/** The text in the current language, with `{name}` replaced from `params`. */
export function t(text: string | Message, params: Params = {}): string {
  const key = text as string;
  const template = getLanguage() === "de" ? (german.get(key) ?? key) : key;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name] ?? "") : match,
  );
}

/** Singular or plural by `count`, which both texts can use as `{count}`. */
export function tn(one: string, other: string, count: number, params: Params = {}): string {
  return t(count === 1 ? one : other, { count, ...params });
}

/** The language menu, on the web and in the app. The languages keep their own names. */
export const languageOptions: { value: LanguagePreference; label: Message }[] = [
  { value: "system", label: msg("System") },
  { value: "en", label: msg("English") },
  { value: "de", label: msg("Deutsch") },
];
