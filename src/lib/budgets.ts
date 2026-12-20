/**
 * Budget periods and status. Pure and client-safe; dates are `YYYY-MM-DD`.
 *
 * Shared by the server (which counts the bookings) and the UI (which words the
 * period), so both agree on which days a budget covers.
 */
import { format } from "date-fns";

import { parseDateString } from "@/lib/format";
import type { Budget, BudgetStatus, BudgetTone, DateString, Transaction } from "@/shared/types";

import { daysBetween } from "./dates";

type BudgetPeriodFields = Pick<Budget, "period" | "startDate" | "endDate">;

const pad = (n: number) => String(n).padStart(2, "0");

/** The days the budget covers right now: its range, or the current month or year. */
export function budgetWindow(
  budget: BudgetPeriodFields,
  today: DateString,
): { start: DateString; end: DateString } {
  const [year, month] = today.split("-").map(Number);
  if (budget.period === "monthly") {
    const lastDay = new Date(year, month, 0).getDate();
    return { start: `${year}-${pad(month)}-01`, end: `${year}-${pad(month)}-${pad(lastDay)}` };
  }
  if (budget.period === "yearly") return { start: `${year}-01-01`, end: `${year}-12-31` };
  const start = budget.startDate ?? today;
  return { start, end: budget.endDate ?? start };
}

const cents = (n: number) => Math.round(n * 100);

/** The share at which a budget turns amber when it sets none. */
export const defaultWarnAt = 80;

export function budgetTone(share: number, warnAt: number): BudgetTone {
  if (share > 1) return "over";
  return share * 100 >= (warnAt || defaultWarnAt) ? "warn" : "ok";
}

/** The part of a booking that counts for the budget: all of it unless set. */
export function countedAmount(
  budget: Pick<Budget, "amounts">,
  t: Pick<Transaction, "id" | "amount">,
): number {
  return Math.min(budget.amounts[t.id] ?? t.amount, t.amount);
}

/**
 * Where the budget stands, from the bookings that count. Money that came back
 * (an income linked to the budget, like friends paying their share) is taken
 * off again.
 */
export function budgetStatus(
  budget: Pick<Budget, "amount" | "warnAt" | "amounts"> & BudgetPeriodFields,
  counted: readonly Pick<Transaction, "id" | "type" | "amount">[],
  today: DateString,
): BudgetStatus {
  const { start, end } = budgetWindow(budget, today);
  const spentCents = counted.reduce((total, t) => {
    const part = cents(countedAmount(budget, t));
    return total + (t.type === "income" ? -part : part);
  }, 0);
  const spent = spentCents / 100;
  const length = daysBetween(start, end) + 1;
  const elapsed = today < start ? 0 : today > end ? length : daysBetween(start, today) + 1;
  const share = budget.amount > 0 ? spent / budget.amount : 0;
  return {
    windowStart: start,
    windowEnd: end,
    spent,
    left: (cents(budget.amount) - spentCents) / 100,
    share,
    pace: length > 0 ? elapsed / length : 1,
    tone: budgetTone(share, budget.warnAt),
    daysLeft: length - elapsed,
    isActive: today >= start && today <= end,
    count: counted.length,
  };
}

/** Whether a booking counts for the budget on its category alone. */
export function matchesBudget(
  budget: Pick<Budget, "categories" | "excludedIds">,
  t: Pick<Transaction, "id" | "type" | "category" | "date">,
  window: { start: DateString; end: DateString },
): boolean {
  return (
    t.type === "expense" &&
    t.date >= window.start &&
    t.date <= window.end &&
    budget.categories.includes(t.category) &&
    !budget.excludedIds.includes(t.id)
  );
}

/** "1 Nov to 24 Dec 2027", "Every month", "Every year". */
export function formatBudgetPeriod(budget: BudgetPeriodFields): string {
  if (budget.period === "monthly") return "Every month";
  if (budget.period === "yearly") return "Every year";
  if (!budget.startDate) return "No dates yet";
  const from = parseDateString(budget.startDate);
  const to = parseDateString(budget.endDate ?? budget.startDate);
  if (from.getFullYear() !== to.getFullYear()) {
    return `${format(from, "d MMM yyyy")} to ${format(to, "d MMM yyyy")}`;
  }
  return `${format(from, "d MMM")} to ${format(to, "d MMM yyyy")}`;
}

/** "1 Nov to 24 Dec · 14 days left", "Every month · December", "… · ended". */
export function formatBudgetSpan(budget: BudgetPeriodFields, status: BudgetStatus): string {
  const start = parseDateString(status.windowStart);
  if (budget.period === "monthly") return `Every month · ${format(start, "MMMM")}`;
  if (budget.period === "yearly") return `Every year · ${format(start, "yyyy")}`;
  const dates = formatBudgetPeriod(budget);
  if (!status.isActive) return status.daysLeft > 0 ? `${dates} · not started` : `${dates} · ended`;
  return `${dates} · ${status.daysLeft} ${status.daysLeft === 1 ? "day" : "days"} left`;
}
