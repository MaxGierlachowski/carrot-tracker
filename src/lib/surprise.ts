/**
 * Surprises: a gift booked by one member of a shared tracker stays a secret
 * from the others until a reveal day. The amount still counts everywhere, only
 * what was bought (description, merchant, note) is withheld.
 */
import { msg } from "@/lib/i18n";
import type { DateString } from "@/shared/types";

export const surpriseLabel = msg("Surprise");

export const todayUtc = (): DateString => new Date().toISOString().slice(0, 10);

/** True while `viewerId` may not see what `ownerId` bought. */
export function isHiddenFrom(
  until: string | null | undefined,
  ownerId: string,
  viewerId: string | null,
  today: DateString = todayUtc(),
): boolean {
  return Boolean(until && viewerId && ownerId !== viewerId && until.slice(0, 10) > today);
}

/** The next Christmas Day, the default reveal day. */
export function nextChristmas(today: DateString = todayUtc()): DateString {
  const year = Number(today.slice(0, 4));
  const thisYear = `${year}-12-25`;
  return today < thisYear ? thisYear : `${year + 1}-12-25`;
}
