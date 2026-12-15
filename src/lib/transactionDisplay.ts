/**
 * Labels and grouping for transaction lists. Dates in list chrome are English
 * ("14 Dec", "Yesterday, 13 Dec") to match the UI copy; amounts stay German.
 */
import { differenceInCalendarDays, format } from "date-fns";

import { parseDateString } from "@/lib/format";
import type { Frequency } from "@/shared/types";

/** `2026-12-14` -> `14 Dec`. */
export function formatShortDay(date: string): string {
  return format(parseDateString(date), "d MMM");
}

/** `Today, 14 Dec`, `Yesterday, 13 Dec`, `Friday, 12 Dec`, or `3 Nov 2025` in another year. */
export function formatDayHeading(date: string, today = new Date()): string {
  const day = parseDateString(date);
  const daysAgo = differenceInCalendarDays(today, day);
  if (daysAgo === 0) return `Today, ${format(day, "d MMM")}`;
  if (daysAgo === 1) return `Yesterday, ${format(day, "d MMM")}`;
  if (day.getFullYear() !== today.getFullYear()) return format(day, "EEEE, d MMM yyyy");
  return format(day, "EEEE, d MMM");
}

/** `2026-12` -> `December 2026`. */
export function formatMonthHeading(month: string): string {
  return format(parseDateString(`${month}-01`), "MMMM yyyy");
}

/** When a payment is due: `Today`, `Tomorrow`, or `18 Dec`. */
export function formatDue(date: string, daysUntil: number): string {
  if (daysUntil <= 0) return "Today";
  if (daysUntil === 1) return "Tomorrow";
  return formatShortDay(date);
}

const units: Record<Frequency, [string, string]> = {
  daily: ["daily", "days"],
  weekly: ["weekly", "weeks"],
  monthly: ["monthly", "months"],
  yearly: ["yearly", "years"],
};

/** `monthly`, `every 2 weeks`, `every 3 months`. */
export function frequencyLabel(frequency: Frequency, interval = 1): string {
  const [single, plural] = units[frequency];
  return interval > 1 ? `every ${interval} ${plural}` : single;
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
