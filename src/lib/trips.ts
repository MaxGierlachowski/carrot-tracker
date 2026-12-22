/**
 * Trip dates in words and where a trip stands relative to today. Pure and
 * client-safe; dates are `YYYY-MM-DD` strings.
 */
import { format } from "date-fns";

import { formatPattern, parseDateString } from "@/lib/format";
import { t, tn } from "@/lib/i18n";
import type { Transaction, Trip, TripTotals } from "@/shared/types";

import { daysBetween } from "./dates";

type TripDates = Pick<Trip, "startDate" | "endDate">;

/** `current` is "happening now"; `undated` has no start date. */
export type TripPhase = "upcoming" | "current" | "past" | "undated";

export function tripPhase(trip: TripDates, today: string): TripPhase {
  const start = trip.startDate;
  if (!start) return "undated";
  const end = trip.endDate ?? start;
  if (today < start) return "upcoming";
  if (today > end) return "past";
  return "current";
}

/** Days the trip lasts, both ends included; null without dates. */
export function tripLength(trip: TripDates): number | null {
  if (!trip.startDate) return null;
  return daysBetween(trip.startDate, trip.endDate ?? trip.startDate) + 1;
}

/** "12 to 15 Dec 2026", "28 Dec 2026 to 3 Jan 2027", "No dates yet". */
export function formatTripDates(trip: TripDates): string {
  if (!trip.startDate) return t("No dates yet");
  const from = parseDateString(trip.startDate);
  const to = parseDateString(trip.endDate ?? trip.startDate);
  if (trip.startDate === (trip.endDate ?? trip.startDate)) return formatPattern(from, "d MMM yyyy");
  if (from.getFullYear() !== to.getFullYear()) {
    return t("{from} to {to}", {
      from: formatPattern(from, "d MMM yyyy"),
      to: formatPattern(to, "d MMM yyyy"),
    });
  }
  if (from.getMonth() !== to.getMonth()) {
    return t("{from} to {to}", {
      from: formatPattern(from, "d MMM"),
      to: formatPattern(to, "d MMM yyyy"),
    });
  }
  return t("{from} to {to}", {
    from: formatPattern(from, "d"),
    to: formatPattern(to, "d MMM yyyy"),
  });
}

/** "12 to 15 Dec 2026 · 4 days". */
export function formatTripSpan(trip: TripDates): string {
  const days = tripLength(trip);
  const dates = formatTripDates(trip);
  return days === null
    ? dates
    : tn("{dates} · {count} day", "{dates} · {count} days", days, { dates });
}

/** Every date from start to end, for a trip of at most `max` days; else null. */
export function tripDates(trip: TripDates, max = 31): string[] | null {
  const days = tripLength(trip);
  if (!trip.startDate || days === null || days > max) return null;
  const start = parseDateString(trip.startDate);
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return format(d, "yyyy-MM-dd");
  });
}

const cents = (n: number) => Math.round(n * 100);

/** Count, spending and income of each trip, from the linked bookings in `rows`. */
export function totalsOfTrips(trips: readonly Trip[], rows: readonly Transaction[]): TripTotals[] {
  const byId = new Map(rows.map((r) => [r.id, r]));

  return trips.map((trip) => {
    let count = 0;
    let expenses = 0;
    let income = 0;
    for (const id of trip.transactionIds) {
      const row = byId.get(id);
      if (!row) continue;
      count++;
      if (row.type === "expense") expenses += cents(row.amount);
      else income += cents(row.amount);
    }
    return { tripId: trip.id, count, expenses: expenses / 100, income: income / 100 };
  });
}
