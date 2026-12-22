/**
 * What counts for a budget, and where it stands.
 *
 * A booking counts when it is an expense of one of the budget's categories in
 * the current period, or when someone added it by hand, unless it was taken
 * back out. Transfers between own accounts and rows dated after today never
 * count, exactly as in the dashboard totals.
 */
import type PocketBase from "pocketbase";

import {
  checkBooking,
  evaluateBudget,
  type EvaluatedBudget,
  pendingBookings,
} from "@/lib/budgetCheck";
import { budgetWindow } from "@/lib/budgets";
import type {
  Budget,
  BudgetCheck,
  BudgetDetail,
  BudgetSummary,
  DateString,
  Id,
  Transaction,
} from "@/shared/types";

import * as accountsRepo from "../repositories/accounts";
import * as budgetsRepo from "../repositories/budgets";
import * as transactionsRepo from "../repositories/transactions";
import { todayIso } from "./banking/window";
import { countedUntil } from "./reports";
import { detectTransfers } from "./transfers";

/** Loads each period's rows once, however many budgets share it. */
class PeriodRows {
  private cache = new Map<string, Promise<Transaction[]>>();

  constructor(
    private pb: PocketBase,
    private trackerId: Id,
    private today: DateString,
  ) {}

  get(start: DateString, end: DateString): Promise<Transaction[]> {
    const key = `${start}:${end}`;
    let rows = this.cache.get(key);
    if (!rows) {
      rows = this.load(start, end);
      this.cache.set(key, rows);
    }
    return rows;
  }

  private async load(start: DateString, end: DateString): Promise<Transaction[]> {
    const endDate = countedUntil(end, this.today);
    if (endDate < start) return [];
    const rows = await transactionsRepo.listAll(
      this.pb,
      { trackerId: this.trackerId, startDate: start, endDate },
      { expand: true },
    );
    const accounts = await accountsRepo.listForTracker(this.pb, this.trackerId);
    const { hiddenIds } = await detectTransfers(this.pb, this.trackerId, rows, accounts);
    return rows.filter((r) => !hiddenIds.has(r.id));
  }
}

async function evaluate(
  pb: PocketBase,
  trackerId: Id,
  budget: Budget,
  periods: PeriodRows,
  today: DateString,
): Promise<EvaluatedBudget> {
  const window = budgetWindow(budget, today);
  const rows = await periods.get(window.start, window.end);
  // A date range also keeps bookings added by hand from outside its dates
  // (a gift bought in October for a November to December budget).
  const inRows = new Set(rows.map((r) => r.id));
  const outside =
    budget.period === "range" ? budget.transactionIds.filter((id) => !inRows.has(id)) : [];
  const ids = outside.length ? await transactionsRepo.idsInTracker(pb, trackerId, outside) : [];
  const extra = await transactionsRepo.getManyByIds(pb, [...ids]);
  return evaluateBudget(budget, rows, extra, today);
}

/** Every budget of the tracker with its status, active ones first. */
export async function listSummaries(
  pb: PocketBase,
  trackerId: Id,
  today = todayIso(),
): Promise<BudgetSummary[]> {
  const budgets = await budgetsRepo.listForTracker(pb, trackerId);
  const periods = new PeriodRows(pb, trackerId, today);
  const all = await Promise.all(budgets.map((b) => evaluate(pb, trackerId, b, periods, today)));
  return all.map((e) => e.summary);
}

export async function detail(
  pb: PocketBase,
  trackerId: Id,
  budget: Budget,
  today = todayIso(),
): Promise<BudgetDetail> {
  const periods = new PeriodRows(pb, trackerId, today);
  const [{ summary, counted }, items] = await Promise.all([
    evaluate(pb, trackerId, budget, periods, today),
    budgetsRepo.listItems(pb, trackerId, budget.id),
  ]);
  return { ...summary, items, transactions: counted };
}

/** After a booking was saved: which budgets count it, and which it might belong to. */
export async function check(
  pb: PocketBase,
  trackerId: Id,
  transaction: Transaction,
  today = todayIso(),
): Promise<BudgetCheck> {
  const budgets = await budgetsRepo.listForTracker(pb, trackerId);
  const periods = new PeriodRows(pb, trackerId, today);
  const all = await Promise.all(budgets.map((b) => evaluate(pb, trackerId, b, periods, today)));
  return checkBooking(all, transaction, today);
}

/**
 * For the overview: recent bookings (bank sync included) that might belong to
 * an active budget, and what was counted lately in budgets that report every
 * booking. The client hides what it has already shown.
 */
export async function pending(
  pb: PocketBase,
  trackerId: Id,
  today = todayIso(),
): Promise<BudgetCheck> {
  const budgets = await budgetsRepo.listForTracker(pb, trackerId);
  const periods = new PeriodRows(pb, trackerId, today);
  const all = await Promise.all(budgets.map((b) => evaluate(pb, trackerId, b, periods, today)));
  return pendingBookings(all, today);
}
