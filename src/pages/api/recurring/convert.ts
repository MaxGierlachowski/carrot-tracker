import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { convertToRecurring } from "@/server/services/recurring";
import { createRecurringBody, recordId } from "@/shared/schemas";

const body = createRecurringBody.omit({ type: true }).extend({ transactionId: recordId });

/** Turns an existing one-off transaction into the first occurrence of a series. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const input = await readBody(request, body as unknown as z.ZodSchema<z.infer<typeof body>>);
  const transaction = await transactionsRepo.getById(locals.pb, input.transactionId);
  if (!transaction) throw notFound("Transaction not found");
  if (transaction.recurringId) throw badRequest("That transaction is already part of a series");

  const template = await convertToRecurring(locals.pb, transaction.id, {
    trackerId,
    userId: user.id,
    type: transaction.type,
    description: input.description,
    amount: input.amount,
    category: input.category,
    frequency: input.frequency,
    startDate: input.startDate,
    endDate: input.endDate ?? null,
    accountId: input.accountId ?? transaction.accountId,
  });

  return json({ data: template }, 201);
});
