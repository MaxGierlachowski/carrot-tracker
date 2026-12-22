/**
 * The dashboard filters: date range and account, kept in the query string so
 * a link or a reload keeps them, and announced with `filters-changed` so every
 * island on the page refetches without a reload.
 *
 * Event detail, unchanged from before this module existed:
 * `{ accountId: string | null }` or `{ dateRange: { from, to } | undefined }`.
 */
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  endOfMonth,
  endOfYear,
  format,
  isSameDay,
  isSameMonth,
  isSameYear,
  startOfMonth,
  startOfYear,
  subMonths,
} from "date-fns";

import { emit } from "@/lib/events";
import { formatPattern, parseDateString, toDateString } from "@/lib/format";
import { type Message, msg, t } from "@/lib/i18n";
import type { Account } from "@/shared/types";

export interface DateRangeValue {
  from: Date;
  to: Date;
}

/** The Select value of "All accounts". Never sent to the API, which only takes real ids. */
export const ALL_ACCOUNTS_VALUE = "all";

/** Account and date filters belong to the tracker they were chosen in. */
const trackerScopedParams = ["account_id", "start_date", "end_date"];

export interface Filters {
  /** `YYYY-MM-DD`, or undefined for all time. */
  startDate?: string;
  endDate?: string;
  /** null: all accounts, the default. */
  accountId: string | null;
}

/** The filters in a URL's query string. */
export function readFilters(search: string): Filters {
  const params = new URLSearchParams(search);
  const startDate = params.get("start_date") || undefined;
  const endDate = params.get("end_date") || undefined;
  const hasRange = Boolean(startDate && endDate);
  return {
    startDate: hasRange ? startDate : undefined,
    endDate: hasRange ? endDate : undefined,
    accountId: params.get("account_id") || null,
  };
}

export function toDateRange(filters: Pick<Filters, "startDate" | "endDate">) {
  if (!filters.startDate || !filters.endDate) return undefined;
  return { from: parseDateString(filters.startDate), to: parseDateString(filters.endDate) };
}

/**
 * Which account to show as selected: the one in the URL, or null for all
 * accounts when none is named or the named one is gone.
 */
export function resolveAccountSelection(
  accounts: Account[],
  accountId: string | null,
): Account | null {
  return accountId ? (accounts.find((a) => a.id === accountId) ?? null) : null;
}

/** The same page without the previous tracker's account and date filters. */
export function withoutTrackerFilters(href: string): string {
  const url = new URL(href);
  for (const param of trackerScopedParams) url.searchParams.delete(param);
  return url.toString();
}

/** Writes the range into the URL and tells the page. */
export function setDateRangeFilter(range: DateRangeValue | undefined): void {
  const url = new URL(window.location.href);
  if (range) {
    url.searchParams.set("start_date", toDateString(range.from));
    url.searchParams.set("end_date", toDateString(range.to));
  } else {
    url.searchParams.delete("start_date");
    url.searchParams.delete("end_date");
  }
  window.history.replaceState(window.history.state, "", url);
  emit("filters-changed", { dateRange: range });
}

/** Writes the account into the URL and tells the page. */
export function setAccountFilter(accountId: string | null) {
  const url = new URL(window.location.href);
  if (accountId) url.searchParams.set("account_id", accountId);
  else url.searchParams.delete("account_id");
  window.history.replaceState(window.history.state, "", url);
  emit("filters-changed", { accountId });
}

function isWholeMonths(range: DateRangeValue): boolean {
  return (
    isSameDay(range.from, startOfMonth(range.from)) && isSameDay(range.to, endOfMonth(range.to))
  );
}

/**
 * The next or previous period of the same length: whole months step by their
 * count (a month, a quarter, a year), any other range by its number of days.
 */
export function shiftDateRange(range: DateRangeValue, direction: 1 | -1): DateRangeValue {
  if (isWholeMonths(range)) {
    const months = (differenceInCalendarMonths(range.to, range.from) + 1) * direction;
    const from = addMonths(range.from, months);
    return { from, to: endOfMonth(addMonths(range.to, months)) };
  }
  const days = (differenceInCalendarDays(range.to, range.from) + 1) * direction;
  return { from: addDays(range.from, days), to: addDays(range.to, days) };
}

/**
 * `December 2026`, `Jul to Dec 2026`, `2026`, `1 to 15 Dec 2026`. `short`
 * abbreviates for narrow screens: `Dec 2026`, `Jul–Dec`.
 */
export function formatRangeLabel(
  range: DateRangeValue | undefined,
  opts: { short?: boolean } = {},
): string {
  if (!range) return t("All time");
  const { from, to } = range;
  if (isWholeMonths(range)) {
    if (isSameMonth(from, to)) return formatPattern(from, opts.short ? "MMM yyyy" : "MMMM yyyy");
    if (isSameYear(from, to) && from.getMonth() === 0 && to.getMonth() === 11) {
      return format(from, "yyyy");
    }
    if (opts.short && isSameYear(from, to))
      return `${formatPattern(from, "MMM")}–${formatPattern(to, "MMM")}`;
    return isSameYear(from, to)
      ? t("{from} to {to}", {
          from: formatPattern(from, "MMM"),
          to: formatPattern(to, "MMM yyyy"),
        })
      : t("{from} to {to}", {
          from: formatPattern(from, "MMM yyyy"),
          to: formatPattern(to, "MMM yyyy"),
        });
  }
  if (isSameDay(from, to)) return formatPattern(from, "d MMM yyyy");
  if (isSameMonth(from, to))
    return t("{from} to {to}", {
      from: formatPattern(from, "d"),
      to: formatPattern(to, "d MMM yyyy"),
    });
  return isSameYear(from, to)
    ? t("{from} to {to}", {
        from: formatPattern(from, "d MMM"),
        to: formatPattern(to, "d MMM yyyy"),
      })
    : t("{from} to {to}", {
        from: formatPattern(from, "d MMM yyyy"),
        to: formatPattern(to, "d MMM yyyy"),
      });
}

const months = (today: Date, back: number): DateRangeValue => ({
  from: startOfMonth(subMonths(today, back)),
  to: endOfMonth(today),
});

/** The period picker's shortcuts, on the web and in the app. All time has no range. */
export const rangePresets: {
  label: Message;
  range: (today?: Date) => DateRangeValue | undefined;
}[] = [
  { label: msg("This month"), range: (today = new Date()) => months(today, 0) },
  {
    label: msg("Last month"),
    range: (today = new Date()) => months(subMonths(today, 1), 0),
  },
  { label: msg("Last 3 months"), range: (today = new Date()) => months(today, 2) },
  { label: msg("Last 6 months"), range: (today = new Date()) => months(today, 5) },
  {
    label: msg("This year"),
    range: (today = new Date()) => ({ from: startOfYear(today), to: endOfYear(today) }),
  },
  { label: msg("All time"), range: () => undefined },
];
