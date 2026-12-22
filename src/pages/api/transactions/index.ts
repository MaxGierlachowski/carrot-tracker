import { buildTransactionPage, transferRows } from "@/lib/transactionPage";
import type { TransactionRow } from "@/lib/transactionQuery";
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

  let visible: TransactionRow[] = all.filter((t) => !hiddenIds.has(t.id));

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

  const page = buildTransactionPage(visible, transferRows(all, pairs), q);
  return json({ ...page, transferPairs: pairs, aiEnabled: settings.aiEnabled });
});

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
