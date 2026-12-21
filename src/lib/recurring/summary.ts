/**
 * How a recurring series reads on screen: its schedule in words, its next due
 * date and what it costs per month. Pure and client-safe.
 */

import { formatPattern, parseDateString } from "@/lib/format";
import { getLanguage, t } from "@/lib/i18n";
import type { Frequency, RecurringTemplate } from "@/shared/types";

import { shiftDays } from "../dates";
import { nextOccurrence, schedule } from "./schedule";

type SeriesSchedule = Pick<
  RecurringTemplate,
  "frequency" | "interval" | "startDate" | "endDate" | "excludedDates" | "anchorDay" | "weekendRoll"
>;

/** A series still produces bookings when it has no end or ends today or later. */
export function isSeriesActive(series: Pick<RecurringTemplate, "endDate">, today: string): boolean {
  return !series.endDate || series.endDate >= today;
}

const periodsPerMonth: Record<Frequency, number> = {
  daily: 365.25 / 12,
  weekly: 365.25 / 12 / 7,
  monthly: 1,
  yearly: 1 / 12,
};

/** What the series costs (or brings in) in an average month. */
export function monthlyEquivalent(
  series: Pick<RecurringTemplate, "amount" | "frequency" | "interval">,
): number {
  return (series.amount * periodsPerMonth[series.frequency]) / Math.max(1, series.interval);
}

/** The first due date on or after `today`, or null once the series has ended. */
export function nextDue(series: SeriesSchedule, today: string): string | null {
  return nextOccurrence(schedule({ ...series }), shiftDays(today, -1));
}

/** `1st`, `2nd`, `13th`, `22nd`; in German `1.`. */
export function ordinal(n: number): string {
  if (getLanguage() === "de") return `${n}.`;
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

/** "Monthly", "Every 2 weeks", "Quarterly". */
export function repeatLabel(frequency: Frequency, interval = 1): string {
  const n = Math.max(1, interval);
  if (n === 1) {
    return { daily: t("Daily"), weekly: t("Weekly"), monthly: t("Monthly"), yearly: t("Yearly") }[
      frequency
    ];
  }
  if (frequency === "monthly" && n === 3) return t("Quarterly");
  return {
    daily: t("Every {n} days", { n }),
    weekly: t("Every {n} weeks", { n }),
    monthly: t("Every {n} months", { n }),
    yearly: t("Every {n} years", { n }),
  }[frequency];
}

/** "Monthly, 1st", "Weekly, Mon", "Yearly, 3 Mar". */
export function scheduleLabel(
  series: Pick<RecurringTemplate, "frequency" | "interval" | "startDate" | "anchorDay">,
): string {
  const base = repeatLabel(series.frequency, series.interval);
  const start = parseDateString(series.startDate);
  const day = series.anchorDay ?? start.getDate();
  if (series.frequency === "monthly") return `${base}, ${ordinal(day)}`;
  if (series.frequency === "weekly") return `${base}, ${formatPattern(start, "EEE")}`;
  if (series.frequency === "yearly") return `${base}, ${day} ${formatPattern(start, "MMM")}`;
  return base;
}

/** The choices of the "Repeats" field: frequency and interval together. */
export const repeatPresets: ReadonlyArray<{ frequency: Frequency; interval: number }> = [
  { frequency: "weekly", interval: 1 },
  { frequency: "weekly", interval: 2 },
  { frequency: "monthly", interval: 1 },
  { frequency: "monthly", interval: 3 },
  { frequency: "monthly", interval: 6 },
  { frequency: "yearly", interval: 1 },
  { frequency: "daily", interval: 1 },
];

export const repeatKey = (frequency: Frequency, interval: number) => `${frequency}:${interval}`;

export function parseRepeatKey(key: string): { frequency: Frequency; interval: number } {
  const [frequency, interval] = key.split(":");
  return { frequency: frequency as Frequency, interval: Number(interval) || 1 };
}
