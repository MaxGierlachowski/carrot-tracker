import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, notFound, readBody } from "@/server/http";
import * as recurringRepo from "@/server/repositories/recurring";
import * as transactionsRepo from "@/server/repositories/transactions";
import { keepsOwnDescription, mergeBooking } from "@/server/services/matching";
import { lookupOrCreateMerchant } from "@/server/services/merchants/resolution";
import { dateString, recordId } from "@/shared/schemas";
import type { Transaction } from "@/shared/types";

const body = z.object({
  matches: z
    .array(
      z.object({
        transactionId: recordId,
        description: z.string().trim().max(500).optional(),
        amount: z.number().positive().optional(),
        /** The statement's booking date; the merged row moves to it. */
        date: dateString.optional(),
      }),
    )
    .min(1)
    .max(500),
});

/** Ids are checked in batches small enough for one PocketBase filter string. */
const LOOKUP_CHUNK = 100;

/**
 * Which of the posted ids actually belong to the active tracker.
 *
 * The route used to take every id on trust: membership of the cookie tracker
 * was checked, but not that the rows were in it, and the collection rules admit
 * every tracker the caller belongs to. A user with two trackers could therefore
 * reconcile and overwrite the amounts of the inactive one's transactions.
 */
async function ownedRows(
  locals: App.Locals,
  trackerId: string,
  ids: string[],
): Promise<Map<string, Transaction>> {
  const owned = new Map<string, Transaction>();
  for (let i = 0; i < ids.length; i += LOOKUP_CHUNK) {
    const rows = await transactionsRepo.listAll(
      locals.pb,
      { trackerId, ids: ids.slice(i, i + LOOKUP_CHUNK) },
      { expand: false },
    );
    for (const row of rows) owned.set(row.id, row);
  }
  return owned;
}

/** The description each series generates its rows with, by series id. */
async function seriesDescriptions(
  locals: App.Locals,
  rows: Iterable<Transaction>,
): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  for (const row of rows) {
    if (!row.recurringId || out.has(row.recurringId)) continue;
    const series = await recurringRepo.getById(locals.pb, row.recurringId);
    out.set(row.recurringId, series?.description ?? null);
  }
  return out;
}

/**
 * Merges statement rows into the transactions they matched: the row takes the
 * statement's date (when sent) and amount (when sent), is marked reconciled and
 * stops being a recurring projection; its category and series stay. It takes
 * the statement's description too, unless the user edited the row's own (see
 * `keepsOwnDescription`). The merchant is resolved from the statement
 * description.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { matches } = await readBody(request, body);
  const owned = await ownedRows(
    locals,
    trackerId,
    matches.map((m) => m.transactionId),
  );
  if (matches.some((m) => !owned.has(m.transactionId))) {
    throw notFound("One or more transactions were not found");
  }

  const adminPb = await getAdminPb();
  const generated = await seriesDescriptions(locals, owned.values());

  let updated = 0;
  for (const match of matches) {
    const row = owned.get(match.transactionId)!;
    const keepDescription = keepsOwnDescription(
      row,
      row.recurringId ? (generated.get(row.recurringId) ?? null) : null,
    );
    const merchant = match.description
      ? await lookupOrCreateMerchant(adminPb, match.description)
      : null;

    await mergeBooking(locals.pb, trackerId, row, {
      description: keepDescription ? undefined : match.description,
      amount: match.amount,
      date: match.date,
      merchantId: merchant?.id,
    });
    updated += 1;
  }

  return json({ data: { updated } });
});
