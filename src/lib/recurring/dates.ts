/**
 * Calendar helpers for recurring schedules on `YYYY-MM-DD` strings. Day
 * shifts and day differences come from `../dates` (`shiftDays`,
 * `daysBetween`), the one implementation the whole app uses.
 *
 * Everything runs in UTC so a server in another timezone, or a DST switch,
 * cannot shift a day. Pure and relative-import only, so the maintenance
 * scripts can load it with tsx.
 */

function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
}

export function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** The date for a 1-based month, with the day clamped to that month's length. */
export function clampedDate(year: number, month: number, day: number): string {
  // Normalise month overflow (month 14 is February of the next year).
  const y = year + Math.floor((month - 1) / 12);
  const m = ((((month - 1) % 12) + 12) % 12) + 1;
  const d = Math.min(day, daysInMonth(y, m));
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parts(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return { year, month, day };
}

/** 0 is Sunday, 6 is Saturday. */
export function weekday(date: string): number {
  return new Date(toUtc(date)).getUTCDay();
}

export const minDate = (a: string, b: string): string => (a < b ? a : b);
export const maxDate = (a: string, b: string): string => (a > b ? a : b);
