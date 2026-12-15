/**
 * Recurring-occurrence maths.
 *
 * Pure and free of any backend dependency: given a schedule and a window, it
 * says which dates fall inside. Turning those dates into rows is the job of
 * `@/server/services/recurring`.
 */
import { daysBetween, shiftDays } from "../dates";
import { clampedDate, parts, weekday } from "./dates";

export type Frequency = "daily" | "weekly" | "monthly" | "yearly";

/** What to do with an occurrence that lands on a Saturday or Sunday. */
export type WeekendRoll = "none" | "following" | "preceding";

/**
 * The parts of a series that decide which dates it produces.
 *
 * `interval` multiplies the frequency: weekly x2 is biweekly, monthly x3 is
 * quarterly, monthly x6 half-yearly. `anchorDay` is the day of the month a
 * monthly or yearly series aims for; it defaults to the start date's day and a
 * day past the month's end (31 in April) lands on its last day.
 */
export interface Schedule {
  frequency: Frequency;
  interval: number;
  startDate: string;
  endDate: string | null;
  excludedDates: readonly string[];
  anchorDay: number | null;
  weekendRoll: WeekendRoll;
}

/** A schedule with the defaults existing templates were created under. */
export function schedule(
  s: Pick<Schedule, "frequency" | "startDate"> & Partial<Schedule>,
): Schedule {
  return {
    interval: 1,
    endDate: null,
    excludedDates: [],
    anchorDay: null,
    weekendRoll: "none",
    ...s,
  };
}

/** Approximate length of one period in days, for tolerances and detection. */
export function periodDays(frequency: Frequency, interval = 1): number {
  const base = { daily: 1, weekly: 7, monthly: 30.44, yearly: 365.25 }[frequency];
  return base * Math.max(1, interval);
}

/** The shortest a period can be, so skipping ahead never skips an occurrence. */
function minPeriodDays(frequency: Frequency, interval: number): number {
  return { daily: 1, weekly: 7, monthly: 28, yearly: 365 }[frequency] * interval;
}

/** How far a booking may land from its due date and still be that occurrence. */
export const DEFAULT_TOLERANCE_DAYS = 5;

/**
 * The matching window for a series: the explicit setting or 5 days, but never
 * half a period or more, so one booking cannot sit between two occurrences.
 */
export function toleranceDays(
  s: Pick<Schedule, "frequency" | "interval">,
  override?: number | null,
) {
  const wanted = override ?? DEFAULT_TOLERANCE_DAYS;
  const cap = Math.max(0, Math.ceil(periodDays(s.frequency, s.interval) / 2) - 1);
  return Math.min(wanted, cap);
}

/** The n-th date of the schedule before any weekend roll. */
function nominalDate(s: Schedule, n: number): string {
  const step = n * Math.max(1, s.interval);
  const start = parts(s.startDate);
  const anchor = s.anchorDay ?? start.day;
  switch (s.frequency) {
    case "daily":
      return shiftDays(s.startDate, step);
    case "weekly":
      return shiftDays(s.startDate, step * 7);
    case "monthly":
      return clampedDate(start.year, start.month + step, anchor);
    case "yearly":
      return clampedDate(start.year + step, start.month, anchor);
  }
}

function roll(date: string, how: WeekendRoll): string {
  if (how === "none") return date;
  const day = weekday(date);
  if (day !== 0 && day !== 6) return date;
  if (how === "following") return shiftDays(date, day === 6 ? 2 : 1);
  return shiftDays(date, day === 6 ? -1 : -2);
}

/**
 * Every occurrence date of the schedule inside [rangeStart, rangeEnd], in
 * order, skipping excluded dates.
 *
 * An occurrence counts when its nominal date is within the series' own start
 * and end, then the weekend roll moves it, then the range is applied -- so a
 * series ending on a Saturday still produces that Saturday's payment on Friday.
 */
export function computeOccurrences(s: Schedule, rangeStart: string, rangeEnd: string): string[] {
  if (rangeEnd < rangeStart) return [];
  const excluded = new Set(s.excludedDates);
  const out: string[] = [];
  const interval = Math.max(1, s.interval);

  // Jump close to the range instead of walking from a start years back.
  const gap = daysBetween(s.startDate, rangeStart) - 7;
  let n = gap > 0 ? Math.floor(gap / minPeriodDays(s.frequency, interval)) : 0;

  // The roll moves a date by at most two days, so look slightly past the end.
  const stopAfter = shiftDays(rangeEnd, 3);
  for (; ; n++) {
    const nominal = nominalDate(s, n);
    if (nominal > stopAfter) break;
    if (s.endDate && nominal > s.endDate) break;
    if (nominal < s.startDate) continue;
    const date = roll(nominal, s.weekendRoll);
    if (date < rangeStart || date > rangeEnd) continue;
    if (excluded.has(date) || excluded.has(nominal)) continue;
    out.push(date);
  }
  return out;
}

/**
 * Pairs existing rows with occurrences, nearest first, each row and each
 * occurrence used at most once, within `tolerance` days.
 *
 * Returns the occurrences no row accounts for. This is what keeps a series from
 * generating a second row for a month whose payment arrived on the 16th
 * instead of the 14th.
 */
export function uncoveredOccurrences(
  occurrences: readonly string[],
  rowDates: readonly string[],
  tolerance: number,
): string[] {
  const pairs: Array<{ o: number; r: number; gap: number }> = [];
  occurrences.forEach((occ, o) => {
    rowDates.forEach((row, r) => {
      const gap = Math.abs(daysBetween(occ, row));
      if (gap <= tolerance) pairs.push({ o, r, gap });
    });
  });
  pairs.sort((a, b) => a.gap - b.gap || a.o - b.o || a.r - b.r);

  const usedOcc = new Set<number>();
  const usedRow = new Set<number>();
  for (const p of pairs) {
    if (usedOcc.has(p.o) || usedRow.has(p.r)) continue;
    usedOcc.add(p.o);
    usedRow.add(p.r);
  }
  return occurrences.filter((_, i) => !usedOcc.has(i));
}

/** The first occurrence strictly after `date`. */
export function nextOccurrence(s: Schedule, date: string): string | null {
  const horizon = shiftDays(date, Math.ceil(periodDays(s.frequency, s.interval) * 2) + 3);
  return computeOccurrences(s, shiftDays(date, 1), horizon)[0] ?? null;
}
