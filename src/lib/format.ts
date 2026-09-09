/**
 * Money and date formatting.
 *
 * One place decides how values are rendered. Before this existed the app had
 * twelve copies of the currency formatter and eleven of the date formatter,
 * which had drifted: most money was formatted as euros in German style, trip
 * totals as US dollars, and dates variously as US, German, or whatever the
 * visitor's browser happened to prefer.
 */

/** The app is single-locale and single-currency for now. Change both here. */
export const LOCALE = "de-DE";
export const CURRENCY = "EUR";

const currencyFormatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: CURRENCY,
});

const currencyNoDecimals = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: CURRENCY,
  maximumFractionDigits: 0,
});

/** `1234.5` -> `1.234,50 €` */
export function formatCurrency(amount: number, opts: { decimals?: boolean } = {}): string {
  const value = Number.isFinite(amount) ? amount : 0;
  return opts.decimals === false
    ? currencyNoDecimals.format(value)
    : currencyFormatter.format(value);
}

/**
 * Parses a date-only `YYYY-MM-DD` string as local midnight.
 *
 * `new Date("2026-03-05")` is parsed as UTC, which renders as the previous day
 * for anyone west of Greenwich. Splitting the parts avoids that.
 */
export function parseDateString(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

/** A `Date` as the `YYYY-MM-DD` string the API expects. */
export function toDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const shortDate = new Intl.DateTimeFormat(LOCALE, {
  year: "numeric",
  month: "short",
  day: "numeric",
});

const longDate = new Intl.DateTimeFormat(LOCALE, {
  year: "numeric",
  month: "long",
  day: "numeric",
});

const monthYear = new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "short" });

const dayMonth = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" });

/** `2026-03-05` -> `5. März 2026`. An absent date renders as an empty string. */
export function formatDate(
  value: string | Date | null | undefined,
  style: "short" | "long" = "short",
): string {
  if (!value) return "";
  const date = typeof value === "string" ? parseDateString(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return style === "long" ? longDate.format(date) : shortDate.format(date);
}

/** Axis and grouping labels: `Mär 2026` for a month, `5. Mär` for a day. */
export function formatDateLabel(value: string, granularity: "days" | "months"): string {
  if (granularity === "months") {
    const [y, m] = value.split("-").map(Number);
    return monthYear.format(new Date(y ?? 1970, (m ?? 1) - 1, 1));
  }
  return dayMonth.format(parseDateString(value));
}

/** A timestamp from the API, rendered with the time of day. */
export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/** `0.87` -> `87%` */
export function formatPercent(fraction: number, decimals = 0): string {
  if (!Number.isFinite(fraction)) return "";
  return `${(fraction * 100).toFixed(decimals)}%`;
}
