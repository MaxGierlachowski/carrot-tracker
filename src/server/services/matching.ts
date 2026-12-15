/**
 * Matches rows from an uploaded bank statement against transactions already
 * recorded, so an import reconciles what exists instead of duplicating it.
 *
 * One implementation covers both directions, since expenses and incomes live in
 * a single collection.
 */
import type PocketBase from "pocketbase";

import { calculateMatchConfidence, suggestCategory } from "@/lib/matching-score";
import type { ParsedTransaction } from "@/lib/parsers/types";
import type { Id, Transaction, TransactionType } from "@/shared/types";

import * as transactionsRepo from "../repositories/transactions";

/** Below this a row is treated as new; at or above it, as the same transaction. */
const MATCH_THRESHOLD = 70;

/** Statement dates and recorded dates drift, so search a window either side. */
const DATE_WINDOW_DAYS = 7;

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

function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y!, m! - 1, d!);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export interface MatchOptions {
  /**
   * Also consider rows with no account. A recurring series created without an
   * account materializes account-less occurrences, and a booking from the bank
   * must still be recognised as that series' payment.
   */
  includeUnassigned?: boolean;
  /** Skip rows already reconciled against a bank booking (bank sync). */
  onlyUnsynced?: boolean;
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
        startDate: shiftDate(dates[0]!, -DATE_WINDOW_DAYS),
        endDate: shiftDate(dates[dates.length - 1]!, DATE_WINDOW_DAYS),
        accountId: widen ? undefined : accountId,
        synced: opts.onlyUnsynced ? false : undefined,
      },
      { expand: false },
    )
  ).filter((t) => !widen || t.accountId === accountId || t.accountId === null);

  const matched: StatementMatch[] = [];
  const unmatched: StatementMatch[] = [];
  /** One existing transaction cannot satisfy two statement rows. */
  const claimed = new Set<Id>();

  for (const row of transactions) {
    // A statement credits income and debits spending, so the sign carries the
    // direction; the stored amount is always a positive magnitude.
    const type: TransactionType = row.amount > 0 ? "income" : "expense";
    const magnitude = Math.abs(row.amount);

    let best: { transaction: Transaction; confidence: number } | null = null;
    for (const candidate of existing) {
      if (candidate.type !== type || claimed.has(candidate.id)) continue;
      const confidence = calculateMatchConfidence(
        { ...row, amount: magnitude },
        candidate.amount,
        candidate.date,
        candidate.description,
      );
      if (confidence >= MATCH_THRESHOLD && (!best || confidence > best.confidence)) {
        best = { transaction: candidate, confidence };
      }
    }

    if (best) {
      claimed.add(best.transaction.id);
      matched.push({
        csvTransaction: row,
        type,
        matched: best.transaction,
        confidence: best.confidence,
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
  }

  return { totalTransactions: transactions.length, matched, unmatched };
}
