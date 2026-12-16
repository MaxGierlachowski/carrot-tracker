/**
 * The period chips on Overview and Statistics. They produce the same
 * `startDate`/`endDate` filters the web's date picker does.
 */
import { endOfMonth, endOfYear, startOfMonth, startOfYear, subMonths } from "date-fns";

import { type Filters, formatRangeLabel, toDateRange } from "@/lib/filters";
import { toDateString } from "@/lib/format";

export type Period = "month" | "last-month" | "year" | "all";

export const PERIODS: { value: Period; label: string }[] = [
  { value: "month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "year", label: "This year" },
  { value: "all", label: "All time" },
];

export function periodFilters(period: Period, today = new Date()): Filters {
  const range = (from: Date, to: Date) => ({
    startDate: toDateString(from),
    endDate: toDateString(to),
    accountId: null,
  });
  switch (period) {
    case "month":
      return range(startOfMonth(today), endOfMonth(today));
    case "last-month": {
      const last = subMonths(today, 1);
      return range(startOfMonth(last), endOfMonth(last));
    }
    case "year":
      return range(startOfYear(today), endOfYear(today));
    case "all":
      return { accountId: null };
  }
}

/** `December 2026`, `2026`, `All time`: the web's range label. */
export function periodLabel(filters: Filters): string {
  return formatRangeLabel(toDateRange(filters));
}
