/**
 * Labels and grouping for transaction lists. Dates in list chrome follow the
 * UI language ("14 Dec", "Yesterday, 13 Dec"); amounts stay German.
 */
import { differenceInCalendarDays } from "date-fns";

import { formatPattern, parseDateString } from "@/lib/format";
import { type Message, msg, t } from "@/lib/i18n";
import type { Frequency } from "@/shared/types";

/** `2026-12-14` -> `14 Dec`. */
export function formatShortDay(date: string): string {
  return formatPattern(parseDateString(date), "d MMM");
}

/** `Today, 14 Dec`, `Yesterday, 13 Dec`, `Friday, 12 Dec`, or `3 Nov 2025` in another year. */
export function formatDayHeading(date: string, today = new Date()): string {
  const day = parseDateString(date);
  const daysAgo = differenceInCalendarDays(today, day);
  if (daysAgo === 0) return t("Today, {date}", { date: formatPattern(day, "d MMM") });
  if (daysAgo === 1) return t("Yesterday, {date}", { date: formatPattern(day, "d MMM") });
  if (day.getFullYear() !== today.getFullYear()) return formatPattern(day, "EEEE, d MMM yyyy");
  return formatPattern(day, "EEEE, d MMM");
}

/** `2026-12` -> `December 2026`. */
export function formatMonthHeading(month: string): string {
  return formatPattern(parseDateString(`${month}-01`), "MMMM yyyy");
}

/** When a payment is due: `Today`, `Tomorrow`, or `18 Dec`. */
export function formatDue(date: string, daysUntil: number): string {
  if (daysUntil <= 0) return t("Today");
  if (daysUntil === 1) return t("Tomorrow");
  return formatShortDay(date);
}

const frequencyLabels: Record<Frequency, [one: Message, other: Message]> = {
  daily: [msg("daily"), msg("every {interval} days")],
  weekly: [msg("weekly"), msg("every {interval} weeks")],
  monthly: [msg("monthly"), msg("every {interval} months")],
  yearly: [msg("yearly"), msg("every {interval} years")],
};

/** `monthly`, `every 2 weeks`, `every 3 months`. */
export function frequencyLabel(frequency: Frequency, interval = 1): string {
  const [one, other] = frequencyLabels[frequency];
  return interval > 1 ? t(other, { interval }) : t(one);
}

/** Consecutive runs of rows sharing a key, in the order given. */
export function groupBy<T>(rows: readonly T[], key: (row: T) => string) {
  const groups: { key: string; rows: T[] }[] = [];
  for (const row of rows) {
    const k = key(row);
    const last = groups.at(-1);
    if (last?.key === k) last.rows.push(row);
    else groups.push({ key: k, rows: [row] });
  }
  return groups;
}

interface Signed {
  type: string;
  amount: number;
}

/**
 * Income minus spending; transfers move money between own accounts and count
 * as nothing. `null` when no row counts, so a transfer-only day shows no total.
 */
export function netTotal(rows: readonly Signed[]): number | null {
  const counted = rows.filter((r) => r.type === "expense" || r.type === "income");
  if (!counted.length) return null;
  return counted.reduce((sum, r) => sum + (r.type === "income" ? r.amount : -r.amount), 0);
}
