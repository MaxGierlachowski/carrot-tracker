/**
 * Shapes `/api/statistics` for the stacked "Expenses over time" chart: every
 * bucket of the period (the API leaves out empty ones), fixed and flexible
 * side by side. Pure and client-safe.
 */
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  endOfMonth,
  format,
  isSameDay,
  startOfMonth,
} from "date-fns";

import { formatPattern, parseDateString, toDateString } from "@/lib/format";
import { tn } from "@/lib/i18n";
import type { CostPoint, Statistics } from "@/shared/types";

export type Granularity = "days" | "months";

export interface StackedBucket {
  /** `YYYY-MM` for a month, `YYYY-MM-DD` for a day. */
  key: string;
  fixed: number;
  flexible: number;
}

/** Every bucket key from `start` to `end`, both included, oldest first. */
export function bucketKeys(start: string, end: string, granularity: Granularity): string[] {
  const from = parseDateString(start);
  const to = parseDateString(end);
  if (to < from) return [];
  if (granularity === "months") {
    const count = differenceInCalendarMonths(to, from) + 1;
    return Array.from({ length: count }, (_, i) => format(addMonths(from, i), "yyyy-MM"));
  }
  const count = differenceInCalendarDays(to, from) + 1;
  return Array.from({ length: count }, (_, i) => toDateString(addDays(from, i)));
}

const byKey = (points: CostPoint[]) => new Map(points.map((p) => [p.date, p.amount]));

/** Expenses per bucket, split into series (fixed) and one-off (flexible). */
export function stackExpenses(stats: Statistics, keys: string[]): StackedBucket[] {
  const fixed = byKey(stats.static.expenses);
  const flexible = byKey(stats.dynamic.expenses);
  return keys.map((key) => ({
    key,
    fixed: fixed.get(key) ?? 0,
    flexible: flexible.get(key) ?? 0,
  }));
}

export const sumPoints = (points: CostPoint[]) => points.reduce((sum, p) => sum + p.amount, 0);

/** The first and last date a bucket covers, for a link to its bookings. */
export function bucketRange(key: string, granularity: Granularity) {
  if (granularity === "days") return { start: key, end: key };
  const first = parseDateString(`${key}-01`);
  return { start: toDateString(startOfMonth(first)), end: toDateString(endOfMonth(first)) };
}

/** "Jul", "Jul 25" across years, "14 Dec" for a day. */
export function bucketLabel(key: string, granularity: Granularity, spansYears: boolean): string {
  if (granularity === "days") return formatPattern(parseDateString(key), "d MMM");
  const date = parseDateString(`${key}-01`);
  return formatPattern(date, spansYears ? "MMM yy" : "MMM");
}

/** "6 months" for whole months, else "45 days". */
export function periodLength(start: string, end: string): string {
  const from = parseDateString(start);
  const to = parseDateString(end);
  const wholeMonths = isSameDay(from, startOfMonth(from)) && isSameDay(to, endOfMonth(to));
  if (wholeMonths) {
    const months = differenceInCalendarMonths(to, from) + 1;
    return tn("{count} month", "{count} months", months);
  }
  const days = differenceInCalendarDays(to, from) + 1;
  return tn("{count} day", "{count} days", days);
}
