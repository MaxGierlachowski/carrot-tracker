import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, parse, readBody } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import { categorizationLog, trackerSettings } from "@/server/repositories/misc";
import * as transactionsRepo from "@/server/repositories/transactions";
import { materialize } from "@/server/services/recurring";
import { detectTransfers } from "@/server/services/transfers";
import type { TransactionQuery } from "@/shared/schemas";
import { createTransactionBody, transactionQuery } from "@/shared/schemas";
import type { Transaction } from "@/shared/types";

/**
 * The main transaction list.
 *
 * Sorting and pagination happen in the database, except when sorting by AI
 * confidence: that value lives in a separate collection, so those rows are
 * gathered and ordered in memory. Transfer legs are hidden from the list, since
 * money moved between the user's own accounts is not spending.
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
    type: q.type,
    startDate: q.startDate,
    endDate: q.endDate,
    category: q.category,
    search: q.search,
    accountId: q.accountId,
  };

  const adminPb = await getAdminPb();
  const settings = await trackerSettings.get(adminPb, trackerId);
  const accounts = await accountsRepo.listForTracker(locals.pb, trackerId);

  // Transfer pairing needs the whole window, not one page of it.
  const all = await transactionsRepo.listAll(locals.pb, filter);
  const { pairs, hiddenIds } = await detectTransfers(locals.pb, trackerId, all, accounts);

  let visible = all.filter((t) => !hiddenIds.has(t.id));

  if (settings.aiEnabled) {
    const entries = await categorizationLog.listForTransactions(
      locals.pb,
      visible.map((t) => t.id),
    );
    visible = visible.map((t) => {
      const entry = entries.get(t.id);
      return entry
        ? {
            ...t,
            ai: {
              confidence: entry.aiConfidence,
              category: entry.aiCategory,
              reason: entry.aiReason,
            },
          }
        : t;
    });
    if (q.aiCategorized) visible = visible.filter((t) => t.ai);
  }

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
  });
});

function sortTransactions(rows: Transaction[], by: string, order: "asc" | "desc"): Transaction[] {
  const dir = order === "asc" ? 1 : -1;
  const compare: Record<string, (a: Transaction, b: Transaction) => number> = {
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
  });
  return json({ data: created }, 201);
});
