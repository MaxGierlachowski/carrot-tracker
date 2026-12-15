import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { convertToRecurring } from "@/server/services/recurring";
import { createRecurringBody, recordId } from "@/shared/schemas";

const body = createRecurringBody.omit({ type: true }).extend({
  transactionId: recordId,
  /** Other existing rows the user identified as the same recurring charge. */
  additionalTransactionIds: z.array(recordId).max(200).optional(),
});

/**
 * Turns an existing transaction, and the look-alikes the user picked, into a
 * recurring series. The rows become its history: no occurrence is generated
 * for a date one of them already accounts for.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const input = await readBody(request, body);
  const ids = [...new Set([input.transactionId, ...(input.additionalTransactionIds ?? [])])];
  // Scoped to the active tracker: the collection rules alone would admit a row
  // from any tracker the caller belongs to.
  const rows = await transactionsRepo.listAll(locals.pb, { trackerId, ids }, { expand: false });
  const transaction = rows.find((r) => r.id === input.transactionId);
  if (!transaction || rows.length !== ids.length) throw notFound("Transaction not found");
  if (transaction.recurringId) throw badRequest("That transaction is already part of a series");

  const { transactionId: _main, additionalTransactionIds: _extras, ...series } = input;
  const { template, attached } = await convertToRecurring(
    locals.pb,
    {
      ...series,
      trackerId,
      userId: user.id,
      type: transaction.type,
      endDate: input.endDate ?? null,
      accountId: input.accountId ?? transaction.accountId,
    },
    rows,
  );

  // `attached` counts the additional rows, as before; the main row is the series' own.
  return json({ data: template, attached: Math.max(0, attached - 1) }, 201);
});
