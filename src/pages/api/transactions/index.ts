import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { found, handle, json, parse, readBody } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as categorizationLog from "@/server/repositories/categorizationLog";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import * as transactionsRepo from "@/server/repositories/transactions";
import { materialize } from "@/server/services/recurring";
import { detectTransfers } from "@/server/services/transfers";
import type { TransactionQuery } from "@/shared/schemas";
import { createTransactionBody, transactionQuery } from "@/shared/schemas";
import type { MonthTotals, Transaction, TransferPair } from "@/shared/types";

/**
 * A row of the list: either a transaction, or a single row standing in for a
 * matched transfer pair whose two legs are hidden.
 */
type ListRow = Omit<Transaction, "type"> & {
  type: Transaction["type"] | "transfer";
  transferPair?: TransferPair;
};

/**
 * The main transaction list.
 *
 * Sorting and pagination happen in the database, except when sorting by AI
 * confidence: that value lives in a separate collection, so those rows are
 * gathered and ordered in memory. The two legs of a transfer are replaced by
 * one transfer row, since money moved between the user's own accounts is not
 * spending -- but it still happened, so hiding it entirely loses it from the
 * history.
 */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const q: TransactionQuery = parse(transactionQuery, Object.fromEntries(url.searchParams));

  // Bring recurring occurrences for the requested window into existence. With
  // no range the list means "everything", and materialize falls back to a
  // bounded default window rather than skipping the series entirely.
  await materialize(locals.pb, trackerId, user.id, q.startDate, q.endDate);

  const filter = {
    trackerId,
    startDate: q.startDate,
    endDate: q.endDate,
    search: q.search,
    accountId: q.accountId,
  };

  const adminPb = await getAdminPb();
  const settings = await trackerSettings.get(adminPb, trackerId);
  const accounts = await accountsRepo.listForTracker(locals.pb, trackerId);

  // Transfer pairing needs the whole window, not one page of it.
  const all = await transactionsRepo.listAll(locals.pb, filter);
  const { pairs, hiddenIds } = await detectTransfers(locals.pb, trackerId, all, accounts);

  let visible: ListRow[] = all.filter((t) => !hiddenIds.has(t.id));

  if (settings.aiEnabled) {
    const entries = await categorizationLog.forTransactions(
      locals.pb,
      visible.map((t) => t.id),
    );
    visible = visible.map((t) => {
      const entry = entries.get(t.id);
      return entry
        ? {
            ...t,
            ai: {
              confidence: entry.confidence,
              category: entry.category,
              reason: entry.reason,
            },
          }
        : t;
    });
    if (q.aiCategorized) visible = visible.filter((t) => t.ai);
  }

  // A transfer is never AI-categorized, so it has no place in that view.
  if (!q.aiCategorized) visible = [...visible, ...transferRows(all, pairs)];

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

  return json({
    data: items,
    total: visible.length,
    page: q.page,
    perPage: q.perPage,
    transferPairs: pairs,
    aiEnabled: settings.aiEnabled,
    monthTotals: totalsByMonth(visible),
  });
});

/**
 * One row per matched pair, built from the expense leg so the row carries real
 * record timestamps and sorts alongside everything else.
 */
function transferRows(all: Transaction[], pairs: TransferPair[]): ListRow[] {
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
function totalsByMonth(rows: ListRow[]): Record<string, MonthTotals> {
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

function sortTransactions(rows: ListRow[], by: string, order: "asc" | "desc"): ListRow[] {
  const dir = order === "asc" ? 1 : -1;
  const compare: Record<string, (a: ListRow, b: ListRow) => number> = {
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

export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const body = await readBody(request, createTransactionBody);
  if (body.accountId) {
    found(
      await accountsRepo.getInTracker(locals.pb, trackerId, body.accountId),
      "Account not found",
    );
  }
  const created = await transactionsRepo.create(locals.pb, {
    trackerId,
    userId: user.id,
    type: body.type,
    description: body.description,
    amount: body.amount,
    category: body.category,
    date: body.date,
    accountId: body.accountId ?? null,
    categorySource: body.categorySource,
    surpriseUntil: body.surpriseUntil ?? null,
  });
  return json({ data: created }, 201);
});
