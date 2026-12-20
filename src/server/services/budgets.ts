/**
 * What counts for a budget, and where it stands.
 *
 * A booking counts when it is an expense of one of the budget's categories in
 * the current period, or when someone added it by hand, unless it was taken
 * back out. Transfers between own accounts and rows dated after today never
 * count, exactly as in the dashboard totals.
 */
import type PocketBase from "pocketbase";

import { budgetStatus, budgetWindow, matchesBudget } from "@/lib/budgets";
import type {
  Budget,
  BudgetCheck,
  BudgetDetail,
  BudgetSuggestion,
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

/** How far back the "might belong here" suggestions look. */
const SUGGEST_DAYS = 14;

const byNewest = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) || b.created.localeCompare(a.created);

const minusDays = (day: DateString, n: number): DateString => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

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

interface Evaluated {
  summary: BudgetSummary;
  counted: Transaction[];
  /** Rows of the period that did not count. */
  others: Transaction[];
}

async function evaluate(
  pb: PocketBase,
  trackerId: Id,
  budget: Budget,
  periods: PeriodRows,
  today: DateString,
): Promise<Evaluated> {
  const window = budgetWindow(budget, today);
  const rows = await periods.get(window.start, window.end);
  const linked = new Set(budget.transactionIds);
  const excluded = new Set(budget.excludedIds);
  const counts = (t: Transaction) =>
    matchesBudget(budget, t, window) || (linked.has(t.id) && !excluded.has(t.id));

  const counted = rows.filter(counts);
  const others = rows.filter((t) => !counts(t));

  // A date range also keeps bookings added by hand from outside its dates
  // (a gift bought in October for a November to December budget).
  if (budget.period === "range") {
    const inRows = new Set(rows.map((r) => r.id));
    const outside = budget.transactionIds.filter((id) => !inRows.has(id) && !excluded.has(id));
    if (outside.length) {
      const ids = await transactionsRepo.idsInTracker(pb, trackerId, outside);
      const extra = await transactionsRepo.getManyByIds(pb, [...ids]);
      counted.push(...extra.filter((t) => t.date <= today));
    }
  }

  counted.sort(byNewest);
  return {
    summary: { budget, status: budgetStatus(budget, counted, today) },
    counted,
    others,
  };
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
  e: Evaluated,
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
export async function check(
  pb: PocketBase,
  trackerId: Id,
  transaction: Transaction,
  today = todayIso(),
): Promise<BudgetCheck> {
  const budgets = await budgetsRepo.listForTracker(pb, trackerId);
  const periods = new PeriodRows(pb, trackerId, today);
  const result: BudgetCheck = { counted: [], suggested: [] };
  for (const budget of budgets) {
    const e = await evaluate(pb, trackerId, budget, periods, today);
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
  const since = minusDays(today, SUGGEST_DAYS);
  const result: BudgetCheck = { counted: [], suggested: [] };
  for (const budget of budgets) {
    const e = await evaluate(pb, trackerId, budget, periods, today);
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
