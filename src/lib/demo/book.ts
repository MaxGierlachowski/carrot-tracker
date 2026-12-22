/** Reads on the demo's bookings, through the same shared rules the server uses. */
import { evaluateBudget } from "@/lib/budgetCheck";
import { budgetWindow } from "@/lib/budgets";
import { daysBetween, shiftDays } from "@/lib/dates";
import { identifyMerchant, keySimilarity, merchantKey } from "@/lib/merchantKey";
import {
  computeOccurrences,
  schedule,
  toleranceDays,
  uncoveredOccurrences,
} from "@/lib/recurring/schedule";
import { pairTransfers } from "@/lib/transferPairs";
import type { Id, RecurringTemplate, Transaction, UpcomingPayment } from "@/shared/types";

import { type DemoState, newTransaction, today } from "./seed";

export interface Period {
  startDate?: string;
  endDate?: string;
  accountId?: Id;
}

const tolerance = (s: RecurringTemplate) => toleranceDays(s, s.toleranceDays);

const rowDates = (state: DemoState, s: RecurringTemplate) =>
  state.transactions.filter((tx) => tx.recurringId === s.id).map((tx) => tx.date);

/** A booking as the API answers it, with the account's name and the merchant. */
export function present(state: DemoState, tx: Transaction): Transaction {
  const { key, name, brand, domain } = identifyMerchant(tx.description);
  return {
    ...tx,
    accountName: state.accounts.find((a) => a.id === tx.accountId)?.name ?? null,
    // An unknown shop keeps its own spelling; the key has lost accents and case.
    merchant: key ? { id: key, name: brand ? name : tx.description, domain, logoUrl: null } : null,
  };
}

/** Books every payment of a series that has come due, up to today. */
export function materialize(state: DemoState): void {
  const now = today();
  for (const s of state.series) {
    const from = s.generateFrom && s.generateFrom > s.startDate ? s.generateFrom : s.startDate;
    const due = computeOccurrences(schedule(s), from, now);
    for (const date of uncoveredOccurrences(due, rowDates(state, s), tolerance(s))) {
      const { type, description, amount, category, accountId } = s;
      state.transactions.push(
        newTransaction(state, {
          type,
          description,
          amount,
          category,
          accountId,
          date,
          recurringId: s.id,
          generated: true,
        }),
      );
    }
  }
}

/** The bookings of a period, newest last, with transfers between own accounts found. */
export function load(state: DemoState, period: Period = {}) {
  const { startDate = "", endDate = "9999", accountId } = period;
  const rows = state.transactions
    .filter(
      (tx) =>
        tx.date >= startDate && tx.date <= endDate && (!accountId || tx.accountId === accountId),
    )
    .map((tx) => present(state, tx));
  const { pairs, hiddenIds } = pairTransfers(rows, state.accounts, state.transferLinks);
  return { rows, pairs, counted: rows.filter((tx) => !hiddenIds.has(tx.id)) };
}

/** Like `load`, without rows dated after today, which count in no total. */
export function loadCounted(state: DemoState, period: Period = {}) {
  const now = today();
  const endDate = period.endDate && period.endDate < now ? period.endDate : now;
  return load(state, { ...period, endDate });
}

export function upcoming(state: DemoState, days: number): UpcomingPayment[] {
  const now = today();
  const end = shiftDays(now, days);
  return state.series
    .flatMap((s) => {
      const from = shiftDays(now, -2 * tolerance(s));
      const occurrences = computeOccurrences(schedule(s), from, end);
      return uncoveredOccurrences(occurrences, rowDates(state, s), tolerance(s))
        .filter((date) => date > now)
        .map((date) => toUpcoming(s, date, now));
    })
    .sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

function toUpcoming(s: RecurringTemplate, date: string, now: string): UpcomingPayment {
  const { type, description, amount, category, accountId, frequency, interval } = s;
  return {
    seriesId: s.id,
    date,
    daysUntil: daysBetween(now, date),
    type,
    description,
    amount,
    category,
    accountId,
    merchant: null,
    frequency,
    interval,
  };
}

export function evaluateBudgets(state: DemoState) {
  const now = today();
  return state.budgets.map((budget) => {
    const window = budgetWindow(budget, now);
    const rows = loadCounted(state, { startDate: window.start, endDate: window.end }).counted;
    const inPeriod = new Set(rows.map((tx) => tx.id));
    const outside = state.transactions
      .filter((tx) => budget.transactionIds.includes(tx.id) && !inPeriod.has(tx.id))
      .map((tx) => present(state, tx));
    return evaluateBudget(budget, rows, outside, now);
  });
}

/** Earlier bookings that look like the same recurring charge as `source`. */
export function similarTo(state: DemoState, source: Transaction): Transaction[] {
  const key = merchantKey(source.description);
  const band = Math.max(2, source.amount * 0.15);
  return state.transactions.filter(
    (tx) =>
      tx.id !== source.id &&
      tx.type === source.type &&
      !tx.recurringId &&
      Math.abs(tx.amount - source.amount) <= band &&
      keySimilarity(merchantKey(tx.description), key) >= 0.8,
  );
}

export const isOpen = (tx: Transaction) =>
  tx.categoryStatus !== "confirmed" && (tx.categoryStatus === "review" || tx.category === "other");
