/**
 * Recognises statement rows that are already in the account, so importing the
 * same file twice (or two overlapping exports) does not double the bookings.
 *
 * A row is a duplicate of an existing transaction with the same account, date,
 * direction, amount and normalized description. Counts matter: two identical
 * coffees on one day are two bookings, so a file with two such rows against an
 * account holding one skips one and imports one.
 */
import type PocketBase from "pocketbase";

import { normalizeText } from "@/lib/strings";
import type { DateString, Id, TransactionType } from "@/shared/types";

import * as transactionsRepo from "../repositories/transactions";

export interface ImportCandidate {
  type: TransactionType;
  description: string;
  amount: number;
  date: DateString;
}

export function importKey(row: ImportCandidate, accountId: Id | null): string {
  return [
    accountId ?? "",
    row.date,
    row.type,
    Math.round(row.amount * 100),
    normalizeText(row.description),
  ].join("|");
}

/** Splits `rows` into the ones to create and the number already present. */
export async function withoutExisting<T extends ImportCandidate>(
  pb: PocketBase,
  trackerId: Id,
  accountId: Id | null,
  rows: readonly T[],
): Promise<{ fresh: T[]; skipped: number }> {
  if (!rows.length) return { fresh: [], skipped: 0 };
  const dates = rows.map((r) => r.date).sort();
  const existing = await transactionsRepo.listAll(
    pb,
    { trackerId, accountId, startDate: dates[0], endDate: dates[dates.length - 1] },
    { expand: false },
  );

  const available = new Map<string, number>();
  for (const t of existing) {
    const key = importKey(t, t.accountId);
    available.set(key, (available.get(key) ?? 0) + 1);
  }

  const fresh: T[] = [];
  let skipped = 0;
  for (const row of rows) {
    const key = importKey(row, accountId);
    const left = available.get(key) ?? 0;
    if (left > 0) {
      available.set(key, left - 1);
      skipped++;
    } else {
      fresh.push(row);
    }
  }
  return { fresh, skipped };
}
