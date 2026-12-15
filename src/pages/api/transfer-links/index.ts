import { z } from "zod";

import { requireTracker } from "@/server/auth";
import { badRequest, found, handle, json, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import * as transferLinks from "@/server/repositories/transferLinks";
import { recordId } from "@/shared/schemas";

const body = z.object({
  expenseId: recordId,
  incomeId: recordId,
  confidence: z.number().int().min(0).max(100).default(100),
});

/** Manually links two transactions as one internal transfer. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const { expenseId, incomeId, confidence } = await readBody(request, body);

  // Both legs must be in the active tracker: the rules alone would admit a
  // leg from any tracker the caller belongs to.
  const legs = await Promise.all([
    transactionsRepo.getInTracker(locals.pb, trackerId, expenseId),
    transactionsRepo.getInTracker(locals.pb, trackerId, incomeId),
  ]);
  const [expense, income] = legs.map((leg) => found(leg, "Transaction not found"));
  if (expense.type !== "expense" || income.type !== "income") {
    throw badRequest("A transfer links one expense to one income");
  }
  if (expense.accountId && expense.accountId === income.accountId) {
    throw badRequest("A transfer must move between two different accounts");
  }

  const link = await transferLinks.create(locals.pb, {
    trackerId,
    userId: user.id,
    expenseId,
    incomeId,
    confidence,
    matchedBy: "manual",
  });
  return json({ data: link }, 201);
});
