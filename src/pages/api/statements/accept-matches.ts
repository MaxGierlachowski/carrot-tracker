import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, notFound, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { lookupOrCreateMerchant } from "@/server/services/merchants/resolution";
import { recordId } from "@/shared/schemas";

const body = z.object({
  matches: z
    .array(
      z.object({
        transactionId: recordId,
        description: z.string().max(500).optional(),
        amount: z.number().positive().optional(),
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
async function ownedIds(
  locals: App.Locals,
  trackerId: string,
  ids: string[],
): Promise<Set<string>> {
  const owned = new Set<string>();
  for (let i = 0; i < ids.length; i += LOOKUP_CHUNK) {
    const rows = await transactionsRepo.listAll(
      locals.pb,
      { trackerId, ids: ids.slice(i, i + LOOKUP_CHUNK) },
      { expand: false },
    );
    for (const row of rows) owned.add(row.id);
  }
  return owned;
}

/**
 * Marks statement rows that matched an existing transaction as reconciled, and
 * attaches the merchant resolved from the statement description.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { matches } = await readBody(request, body);
  const owned = await ownedIds(
    locals,
    trackerId,
    matches.map((m) => m.transactionId),
  );
  if (matches.some((m) => !owned.has(m.transactionId))) {
    throw notFound("One or more transactions were not found");
  }

  const adminPb = await getAdminPb();

  let updated = 0;
  for (const match of matches) {
    const merchant = match.description
      ? await lookupOrCreateMerchant(adminPb, match.description)
      : null;

    await transactionsRepo.update(locals.pb, match.transactionId, {
      reconciled: true,
      ...(match.amount !== undefined ? { amount: match.amount } : {}),
      ...(merchant ? { merchantId: merchant.id } : {}),
    });
    updated += 1;
  }

  return json({ data: { updated } });
});
