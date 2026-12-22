/**
 * One page of the transaction list, from every row of the period. Pure, so the
 * server and the demo mode filter, sort and total the same way.
 */
import type { TransactionQuery } from "@/shared/schemas";
import type { MonthTotals, Transaction, TransferPair } from "@/shared/types";

import type { TransactionPage, TransactionRow } from "./transactionQuery";

/** `rows` without the legs of transfers, which `transfers` stands in for. */
export function buildTransactionPage(
  rows: TransactionRow[],
  transfers: TransactionRow[],
  q: TransactionQuery,
): Pick<TransactionPage, "data" | "total" | "page" | "perPage" | "monthTotals"> {
  let visible = rows;
  // A transfer is never AI-categorized, so it has no place in that view.
  if (!q.aiCategorized) visible = [...rows, ...transfers];

  // The type and category filters run here rather than in the database query so
  // that they apply to the synthesized transfer rows too, and so that whether a
  // transfer is recognised at all does not depend on which tab is open: pairing
  // needs both legs, and a query for expenses alone would never see the income
  // one, leaving the expense leg to masquerade as ordinary spending.
  if (q.type) visible = visible.filter((t) => t.type === q.type);
  if (q.category.length) {
    const wanted = new Set(q.category);
    visible = visible.filter((t) => wanted.has(t.category));
  }
  if (q.categoryStatus) visible = visible.filter((t) => t.categoryStatus === q.categoryStatus);

  visible = sortTransactions(visible, q.sortBy, q.sortOrder);

  const start = (q.page - 1) * q.perPage;
  const items = visible.slice(start, start + q.perPage);

  return {
    data: items,
    total: visible.length,
    page: q.page,
    perPage: q.perPage,
    monthTotals: totalsByMonth(visible),
  };
}

/**
 * One row per matched pair, built from the expense leg so the row carries real
 * record timestamps and sorts alongside everything else.
 */
export function transferRows(all: Transaction[], pairs: TransferPair[]): TransactionRow[] {
  const byId = new Map(all.map((t) => [t.id, t]));
  return pairs.flatMap((pair) => {
    const leg = byId.get(pair.expenseId);
    if (!leg) return [];
    return [
      {
        ...leg,
        type: "transfer" as const,
        amount: pair.amount,
        category: pair.category,
        transferPair: pair,
      },
    ];
  });
}

/** Spending and income of the whole filtered set, per `YYYY-MM`, for the list's month headers. */
function totalsByMonth(rows: TransactionRow[]): Record<string, MonthTotals> {
  const totals: Record<string, MonthTotals> = {};
  for (const row of rows) {
    if (row.type === "transfer") continue;
    const month = row.date.slice(0, 7);
    const entry = (totals[month] ??= { expenses: 0, income: 0 });
    if (row.type === "expense") entry.expenses += row.amount;
    else entry.income += row.amount;
  }
  return totals;
}

function sortTransactions(
  rows: TransactionRow[],
  by: string,
  order: "asc" | "desc",
): TransactionRow[] {
  const dir = order === "asc" ? 1 : -1;
  const compare: Record<string, (a: TransactionRow, b: TransactionRow) => number> = {
    date: (a, b) => a.date.localeCompare(b.date),
    amount: (a, b) => a.amount - b.amount,
    description: (a, b) => a.description.localeCompare(b.description),
    category: (a, b) => a.category.localeCompare(b.category),
    created: (a, b) => a.created.localeCompare(b.created),
    confidence: (a, b) => (a.ai?.confidence ?? -1) - (b.ai?.confidence ?? -1),
  };
  const cmp = compare[by] ?? compare.date!;
  // `created` breaks ties so paging through equal values is stable.
  return [...rows].sort((a, b) => cmp(a, b) * dir || b.created.localeCompare(a.created));
}
