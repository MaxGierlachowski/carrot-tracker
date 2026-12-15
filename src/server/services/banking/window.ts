/** Date arithmetic for the sync window. Pure, so it is tested on its own. */

/** Banks book late and back-date; re-read this far before the last booking. */
const OVERLAP_DAYS = 7;

/** First sync of an account with no start date chosen. */
const DEFAULT_LOOKBACK_DAYS = 30;

export function shiftDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIMEZONE || "Europe/Vienna",
  }).format(new Date());
}

/** Where a sync starts: the later of the chosen start and the overlap window. */
export function syncWindowStart(
  syncFrom: string | null,
  lastBookingDate: string | null,
  today = todayIso(),
): string {
  const floor = syncFrom ?? shiftDays(today, -DEFAULT_LOOKBACK_DAYS);
  if (!lastBookingDate) return floor;
  const resume = shiftDays(lastBookingDate, -OVERLAP_DAYS);
  return resume > floor ? resume : floor;
}

/**
 * Whether a new start date reaches further back than what was already read.
 * Syncs resume from the last booking, so without starting over from the new
 * date the earlier bookings would never be requested.
 */
export function widensHistory(
  previous: string | null,
  next: string | null | undefined,
  lastBookingDate: string | null,
): next is string {
  if (!next || !lastBookingDate) return false;
  return previous === null || next < previous;
}
