/**
 * The totals behind the overview and the statistics, from the counted rows of
 * a period (transfers already left out). Pure, so the server and the demo mode
 * add up the same way.
 */
import type {
  CategoryTotal,
  CostCategory,
  CostPoint,
  Statistics,
  Summary,
  Transaction,
  TransferPair,
} from "@/shared/types";

const cents = (n: number) => Math.round(n * 100);
const toMoney = (c: number) => c / 100;

/** Sums in integer cents, so repeated addition cannot drift. */
const sumCents = (values: number[]): number =>
  values.reduce((total, n) => total + cents(n), 0) / 100;

/** Bucket key for a date: the day itself, or its month. */
const bucketOf = (date: string, granularity: "days" | "months") =>
  granularity === "days" ? date : date.slice(0, 7);

/** Totals per bucket for one transaction type, oldest bucket first. */
function pointsFor(
  rows: Transaction[],
  type: Transaction["type"],
  granularity: "days" | "months",
): CostPoint[] {
  const buckets = new Map<string, number>();
  for (const t of rows) {
    if (t.type !== type) continue;
    const key = bucketOf(t.date, granularity);
    buckets.set(key, (buckets.get(key) ?? 0) + cents(t.amount));
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, c]) => ({ date, amount: toMoney(c) }));
}

const categoryFor = (rows: Transaction[], granularity: "days" | "months"): CostCategory => ({
  expenses: pointsFor(rows, "expense", granularity),
  income: pointsFor(rows, "income", granularity),
});

/** Spending over time, split into recurring and one-off cost. */
export function buildStatistics(
  counted: Transaction[],
  granularity: "days" | "months",
): Statistics {
  // A row of a recurring series is fixed cost; anything else varies.
  return {
    static: categoryFor(
      counted.filter((t) => t.recurringId),
      granularity,
    ),
    dynamic: categoryFor(
      counted.filter((t) => !t.recurringId),
      granularity,
    ),
    granularity,
  };
}

export function summarizeRows(counted: Transaction[], pairs: readonly TransferPair[]): Summary {
  const totalExpenses = sumCents(counted.filter((t) => t.type === "expense").map((t) => t.amount));
  const totalIncome = sumCents(counted.filter((t) => t.type === "income").map((t) => t.amount));

  return {
    totalIncome,
    totalExpenses,
    // Every pair is hidden from the totals, so this is the whole amount moved.
    transferAmount: sumCents(pairs.map((p) => p.amount)),
    balance: Math.round((totalIncome - totalExpenses) * 100) / 100,
    transactionCount: counted.length,
  };
}

/** Spending grouped by category, largest first. */
export function totalsByCategory(counted: readonly Transaction[]): {
  categories: CategoryTotal[];
  total: number;
} {
  const totals = new Map<string, { cents: number; count: number }>();
  for (const t of counted) {
    if (t.type !== "expense") continue;
    const entry = totals.get(t.category) ?? { cents: 0, count: 0 };
    entry.cents += cents(t.amount);
    entry.count += 1;
    totals.set(t.category, entry);
  }

  const grandTotal = [...totals.values()].reduce((s, v) => s + v.cents, 0);
  const categories = [...totals.entries()]
    .map(([category, v]) => ({
      category,
      amount: v.cents / 100,
      count: v.count,
      percentage: grandTotal ? Math.round((v.cents / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return { categories, total: grandTotal / 100 };
}
