/**
 * Which bookings count for a budget and which might belong to it. Pure, so the
 * server and the demo mode count the same way.
 */
import type {
  Budget,
  BudgetCheck,
  BudgetSuggestion,
  BudgetSummary,
  DateString,
  Transaction,
} from "@/shared/types";

import { budgetStatus, budgetWindow, matchesBudget } from "./budgets";
import { shiftDays } from "./dates";

/** How far back the "might belong here" suggestions look. */
const SUGGEST_DAYS = 14;

const byNewest = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) || b.created.localeCompare(a.created);

export interface EvaluatedBudget {
  summary: BudgetSummary;
  counted: Transaction[];
  /** Rows of the period that did not count. */
  others: Transaction[];
}

/**
 * `rows` are the bookings of the budget's current period, `outside` the ones
 * added by hand from other dates, which only a date range keeps.
 */
export function evaluateBudget(
  budget: Budget,
  rows: readonly Transaction[],
  outside: readonly Transaction[],
  today: DateString,
): EvaluatedBudget {
  const window = budgetWindow(budget, today);
  const linked = new Set(budget.transactionIds);
  const excluded = new Set(budget.excludedIds);
  const counts = (t: Transaction) =>
    matchesBudget(budget, t, window) || (linked.has(t.id) && !excluded.has(t.id));

  const counted = rows.filter(counts);
  const others = rows.filter((t) => !counts(t));

  if (budget.period === "range") {
    counted.push(...outside.filter((t) => t.date <= today && !excluded.has(t.id)));
  }

  counted.sort(byNewest);
  return {
    summary: { budget, status: budgetStatus(budget, counted, today) },
    counted,
    others,
  };
}

/**
 * Might `t` belong to a budget it is not counted in? Only when a booking from
 * the same shop (or with the same text) already counts, so an unrelated
 * grocery run in December is not offered as a Christmas gift.
 */
function mightBelong(t: Transaction, counted: readonly Transaction[]): boolean {
  if (t.type !== "expense" || t.isHidden) return false;
  const text = t.description.trim().toLowerCase();
  return counted.some(
    (c) =>
      !c.isHidden &&
      ((t.merchant && c.merchant?.id === t.merchant.id) ||
        c.description.trim().toLowerCase() === text),
  );
}

const suggestion = (
  e: EvaluatedBudget,
  transaction: Transaction,
  today: DateString,
  asIfAdded: boolean,
): BudgetSuggestion => {
  const { budget } = e.summary;
  return {
    budgetId: budget.id,
    budgetTitle: budget.title,
    budgetEmoji: budget.emoji,
    transaction,
    status: asIfAdded ? budgetStatus(budget, [...e.counted, transaction], today) : e.summary.status,
  };
};

/** After a booking was saved: which budgets count it, and which it might belong to. */
export function checkBooking(
  evaluated: readonly EvaluatedBudget[],
  transaction: Transaction,
  today: DateString,
): BudgetCheck {
  const result: BudgetCheck = { counted: [], suggested: [] };
  for (const e of evaluated) {
    const { budget } = e.summary;
    if (!e.summary.status.isActive) continue;
    if (e.counted.some((c) => c.id === transaction.id)) {
      if (budget.notifyEach || e.summary.status.tone !== "ok") {
        result.counted.push(suggestion(e, transaction, today, false));
      }
    } else if (
      budget.askOnMatch &&
      !budget.excludedIds.includes(transaction.id) &&
      e.others.some((o) => o.id === transaction.id) &&
      mightBelong(transaction, e.counted)
    ) {
      result.suggested.push(suggestion(e, transaction, today, true));
    }
  }
  return result;
}

/** Recent bookings that might belong to an active budget, and what was counted lately. */
export function pendingBookings(
  evaluated: readonly EvaluatedBudget[],
  today: DateString,
): BudgetCheck {
  const since = shiftDays(today, -SUGGEST_DAYS);
  const result: BudgetCheck = { counted: [], suggested: [] };
  for (const e of evaluated) {
    const { budget } = e.summary;
    if (!e.summary.status.isActive) continue;
    if (budget.notifyEach) {
      for (const t of e.counted.filter((c) => c.date >= since).slice(0, 3)) {
        result.counted.push(suggestion(e, t, today, false));
      }
    }
    if (budget.askOnMatch) {
      const excluded = new Set(budget.excludedIds);
      for (const t of e.others) {
        if (t.date >= since && !excluded.has(t.id) && mightBelong(t, e.counted)) {
          result.suggested.push(suggestion(e, t, today, true));
        }
      }
    }
  }
  result.suggested.sort((a, b) => byNewest(a.transaction, b.transaction));
  return result;
}
