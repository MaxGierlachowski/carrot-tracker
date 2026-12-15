/**
 * Reconciles bookings -- bank sync rows and uploaded statement rows -- with
 * transactions already recorded, so an import completes what exists instead of
 * duplicating it.
 *
 * Every unconfirmed row is an expectation: a row a recurring series generated,
 * a row entered by hand, a row from an earlier import. Series rows use their
 * series' date tolerance, learned amount band and known payee texts; other
 * rows the plain defaults. Bookings and expectations are paired one to one, best
 * pair first (see `@/lib/recurring/match`).
 *
 * A matched booking merges into its row: one surviving row that carries the
 * booking's date, amount, description and bank id, and keeps the user's
 * category and series.
 */
import type PocketBase from "pocketbase";

import { shiftDays } from "@/lib/dates";
import { suggestCategory } from "@/lib/matching-score";
import type { ParsedTransaction } from "@/lib/parsers/types";
import {
  assign,
  type Booking,
  type Expectation,
  PLAIN_TOLERANCE_DAYS,
  plainAmountBand,
} from "@/lib/recurring/match";
import type { Id, Transaction, TransactionType } from "@/shared/types";

import { isUniqueViolation } from "../db/errors";
import * as recurringRepo from "../repositories/recurring";
import * as transactionsRepo from "../repositories/transactions";
import { seriesExpectation } from "./recurring";

/** How far back a series' bookings teach it its payee texts and amount band. */
const HISTORY_DAYS = 200;

export interface StatementMatch {
  csvTransaction: ParsedTransaction;
  type: TransactionType;
  /** The existing transaction this row appears to be, if any. */
  matched: Transaction | null;
  confidence: number;
  suggestedCategory?: string;
}

export interface StatementResult {
  totalTransactions: number;
  matched: StatementMatch[];
  unmatched: StatementMatch[];
}

export interface MatchOptions {
  /**
   * Also consider rows with no account. A recurring series created without an
   * account generates account-less occurrences, and a booking from the bank
   * must still be recognised as that series' payment.
   */
  includeUnassigned?: boolean;
  /** Skip rows already reconciled against a bank booking (bank sync). */
  onlyUnsynced?: boolean;
}

/** The expectation each existing row stands for. */
async function expectationsFor(
  pb: PocketBase,
  trackerId: Id,
  rows: readonly Transaction[],
): Promise<Expectation[]> {
  const seriesIds = [...new Set(rows.map((r) => r.recurringId).filter((id): id is Id => !!id))];
  const templates = seriesIds.length
    ? new Map(
        (await recurringRepo.listForTracker(pb, trackerId))
          .filter((t) => seriesIds.includes(t.id))
          .map((t) => [t.id, t]),
      )
    : new Map();
  const dates = rows.map((r) => r.date).sort();
  const history = seriesIds.length
    ? await transactionsRepo.listSeriesRows(
        pb,
        seriesIds,
        shiftDays(dates[0]!, -HISTORY_DAYS),
        dates[dates.length - 1]!,
      )
    : [];

  return rows.map((row) => {
    const template = row.recurringId ? templates.get(row.recurringId) : undefined;
    if (!template) {
      return {
        date: row.date,
        amount: row.amount,
        type: row.type,
        descriptions: [row.description],
        toleranceDays: PLAIN_TOLERANCE_DAYS,
        amountBand: plainAmountBand(row.amount),
      };
    }
    const base = seriesExpectation(
      template,
      row.date,
      history.filter((h) => h.recurringId === template.id),
    );
    return {
      ...base,
      amount: row.amount,
      descriptions: [...base.descriptions, row.description],
    };
  });
}

export async function matchStatement(
  pb: PocketBase,
  trackerId: Id,
  transactions: readonly ParsedTransaction[],
  accountId?: Id,
  opts: MatchOptions = {},
): Promise<StatementResult> {
  if (!transactions.length) {
    return { totalTransactions: 0, matched: [], unmatched: [] };
  }

  const dates = transactions.map((t) => t.date).sort();
  const widen = Boolean(accountId && opts.includeUnassigned);
  const existing = (
    await transactionsRepo.listAll(
      pb,
      {
        trackerId,
        startDate: shiftDays(dates[0]!, -PLAIN_TOLERANCE_DAYS),
        endDate: shiftDays(dates[dates.length - 1]!, PLAIN_TOLERANCE_DAYS),
        accountId: widen ? undefined : accountId,
        synced: opts.onlyUnsynced ? false : undefined,
      },
      { expand: false },
    )
  ).filter((t) => !widen || t.accountId === accountId || t.accountId === null);

  // A statement credits income and debits spending, so the sign carries the
  // direction; the stored amount is always a positive magnitude.
  const bookings: Booking[] = transactions.map((row) => ({
    date: row.date,
    amount: Math.abs(row.amount),
    type: row.amount > 0 ? "income" : "expense",
    description: row.description,
  }));
  const expectations = existing.length ? await expectationsFor(pb, trackerId, existing) : [];
  const pairs = new Map(assign(bookings, expectations).map((p) => [p.booking, p] as const));

  const matched: StatementMatch[] = [];
  const unmatched: StatementMatch[] = [];
  transactions.forEach((row, i) => {
    const type = bookings[i]!.type;
    const pair = pairs.get(i);
    if (pair) {
      matched.push({
        csvTransaction: row,
        type,
        matched: existing[pair.expectation]!,
        confidence: pair.score,
      });
    } else {
      unmatched.push({
        csvTransaction: row,
        type,
        matched: null,
        confidence: 0,
        suggestedCategory: suggestCategory(row.description, type === "income"),
      });
    }
  });

  return { totalTransactions: transactions.length, matched, unmatched };
}

/** What a booking contributes when it merges into an existing row. */
export interface BookingFacts {
  date?: string;
  amount?: number;
  description?: string;
  externalId?: string;
  accountId?: Id;
  merchantId?: Id;
  /** The bank's remittance text, for a synced booking. */
  remittance?: string | null;
}

/**
 * Whether a statement merge should keep the row's own description rather than
 * take the statement text: true when the user chose the row's category by hand
 * and its description is not the one its series generates (or it has no
 * series, so a person typed it). The bank's date and amount are taken either
 * way.
 */
export function keepsOwnDescription(
  row: Pick<Transaction, "categorySource" | "description" | "recurringId">,
  seriesDescription: string | null,
): boolean {
  if (row.categorySource !== "manual") return false;
  if (!row.recurringId) return true;
  if (seriesDescription === null) return true;
  return row.description.trim() !== seriesDescription.trim();
}

/**
 * Merges a booking into the row it matched: the row takes the booking's facts,
 * is marked reconciled and stops being a projection; its category and series
 * stay. When the booking is the series' newest and its price changed (12.99 to
 * 13.99), the series follows, so the next occurrence expects the new price.
 *
 * Returns false when a concurrent sync already claimed the bank id.
 */
export async function mergeBooking(
  pb: PocketBase,
  trackerId: Id,
  existing: Transaction,
  facts: BookingFacts,
): Promise<boolean> {
  const patch: transactionsRepo.TransactionPatch = {
    reconciled: true,
    generated: false,
    ...(facts.amount !== undefined ? { amount: facts.amount } : {}),
    ...(facts.description ? { description: facts.description } : {}),
    ...(facts.externalId ? { externalId: facts.externalId } : {}),
    ...(facts.accountId && !existing.accountId ? { accountId: facts.accountId } : {}),
    ...(facts.merchantId ? { merchantId: facts.merchantId } : {}),
    ...(facts.remittance ? { remittance: facts.remittance } : {}),
  };
  const moved = facts.date && facts.date !== existing.date;
  try {
    await transactionsRepo.update(pb, existing.id, moved ? { ...patch, date: facts.date } : patch);
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    if (!moved) return false;
    // Another row of the series sits on the booking's date: keep the due date.
    try {
      await transactionsRepo.update(pb, existing.id, patch);
    } catch (retryErr) {
      if (!isUniqueViolation(retryErr)) throw retryErr;
      return false;
    }
  }

  if (existing.recurringId && facts.amount !== undefined) {
    await followPriceChange(
      pb,
      trackerId,
      existing.recurringId,
      facts.amount,
      facts.date ?? existing.date,
    );
  }
  return true;
}

async function followPriceChange(
  pb: PocketBase,
  trackerId: Id,
  seriesId: Id,
  amount: number,
  date: string,
): Promise<void> {
  const template = await recurringRepo.getById(pb, seriesId);
  if (!template || Math.abs(template.amount - amount) < 0.005) return;
  const later = await transactionsRepo.listAll(
    pb,
    { trackerId, recurringId: seriesId, startDate: shiftDays(date, 1) },
    { expand: false },
  );
  if (later.some((t) => t.synced || t.reconciled)) return;
  await recurringRepo.update(pb, seriesId, { amount });
}
