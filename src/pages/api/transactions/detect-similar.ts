import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, notFound, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { recordId } from "@/shared/schemas";

const body = z.object({ transactionId: recordId });

/** Amounts within this fraction of each other count as the same recurring cost. */
const AMOUNT_TOLERANCE = 0.15;

/**
 * Finds earlier transactions that look like the same recurring charge, so the
 * conversion dialog can offer to fold them into one series.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionId } = await readBody(request, body);
  const source = await transactionsRepo.getById(locals.pb, transactionId);
  if (!source) throw notFound("Transaction not found");

  const candidates = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, type: source.type, search: source.description },
    { expand: false },
  );

  const similar = candidates.filter(
    (t) =>
      t.id !== source.id &&
      !t.recurringId &&
      Math.abs(t.amount - source.amount) <= source.amount * AMOUNT_TOLERANCE,
  );

  return json({ data: { source, similar } });
});
