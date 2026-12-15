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
  format,
  isSameDay,
  isSameMonth,
  isSameYear,
  startOfMonth,
} from "date-fns";

import { emit } from "@/lib/events";
import { parseDateString, toDateString } from "@/lib/format";
import type { Account } from "@/shared/types";

export interface DateRangeValue {
  from: Date;
  to: Date;
}

/**
 * Records that the user deliberately chose "All accounts". A missing
 * `account_id` alone would also mean "nothing picked yet", which falls back to
 * the first account. Not `account_id=all`: every page forwards `account_id` to
 * the API as a real id.
 */
export const ALL_ACCOUNTS_PARAM = "account_scope";
export const ALL_ACCOUNTS_VALUE = "all";

/** Account and date filters belong to the tracker they were chosen in. */
const trackerScopedParams = ["account_id", ALL_ACCOUNTS_PARAM, "start_date", "end_date"];

export interface AccountSelection {
  accountId: string | null;
  isExplicitAll: boolean;
}

export interface Filters {
  /** `YYYY-MM-DD`, or undefined for all time. */
  startDate?: string;
  endDate?: string;
  accountId: string | null;
  isExplicitAll: boolean;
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
    isExplicitAll: params.get(ALL_ACCOUNTS_PARAM) === ALL_ACCOUNTS_VALUE,
  };
}

export function toDateRange(filters: Pick<Filters, "startDate" | "endDate">) {
  if (!filters.startDate || !filters.endDate) return undefined;
  return { from: parseDateString(filters.startDate), to: parseDateString(filters.endDate) };
}

/**
 * Which account to show as selected. The first account is a fallback for a
 * first visit, never an override of a deliberate "All accounts".
 */
export function resolveAccountSelection(
  accounts: Account[],
  selection: AccountSelection,
): Account | null {
  const matched = selection.accountId
    ? (accounts.find((a) => a.id === selection.accountId) ?? null)
    : null;
  return matched ?? (selection.isExplicitAll ? null : (accounts[0] ?? null));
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
export function setAccountFilter(accountId: string | null, isExplicitAll = accountId === null) {
  const url = new URL(window.location.href);
  url.searchParams.delete(ALL_ACCOUNTS_PARAM);
  if (accountId) url.searchParams.set("account_id", accountId);
  else url.searchParams.delete("account_id");
  if (!accountId && isExplicitAll) url.searchParams.set(ALL_ACCOUNTS_PARAM, ALL_ACCOUNTS_VALUE);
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
  if (!range) return "All time";
  const { from, to } = range;
  if (isWholeMonths(range)) {
    if (isSameMonth(from, to)) return format(from, opts.short ? "MMM yyyy" : "MMMM yyyy");
    if (isSameYear(from, to) && from.getMonth() === 0 && to.getMonth() === 11) {
      return format(from, "yyyy");
    }
    if (opts.short && isSameYear(from, to)) return `${format(from, "MMM")}–${format(to, "MMM")}`;
    return isSameYear(from, to)
      ? `${format(from, "MMM")} to ${format(to, "MMM yyyy")}`
      : `${format(from, "MMM yyyy")} to ${format(to, "MMM yyyy")}`;
  }
  if (isSameDay(from, to)) return format(from, "d MMM yyyy");
  if (isSameMonth(from, to)) return `${format(from, "d")} to ${format(to, "d MMM yyyy")}`;
  return isSameYear(from, to)
    ? `${format(from, "d MMM")} to ${format(to, "d MMM yyyy")}`
    : `${format(from, "d MMM yyyy")} to ${format(to, "d MMM yyyy")}`;
}
