import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, notFound, readBody } from "@/server/http";
import { badRequest } from "@/server/http";
import { transferLinks } from "@/server/repositories/misc";
import * as transactionsRepo from "@/server/repositories/transactions";
import { recordId } from "@/shared/schemas";

const body = z.object({
  expenseId: recordId,
  incomeId: recordId,
  confidence: z.number().int().min(0).max(100).default(100),
});

/** Manually links two transactions as one internal transfer. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { expenseId, incomeId, confidence } = await readBody(request, body);
  const score = confidence ?? 100;

  const [expense, income] = await Promise.all([
    transactionsRepo.getById(locals.pb, expenseId),
    transactionsRepo.getById(locals.pb, incomeId),
  ]);
  if (!expense || !income) throw notFound("Transaction not found");
  if (expense.type !== "expense" || income.type !== "income") {
    throw badRequest("A transfer links one expense to one income");
  }
  if (expense.accountId && expense.accountId === income.accountId) {
    throw badRequest("A transfer must move between two different accounts");
  }

  return json(
    {
      data: await transferLinks.create(locals.pb, {
        trackerId,
        userId: user.id,
        expenseId,
        incomeId,
        confidence: score,
        matchedBy: "manual",
      }),
    },
    201,
  );
});
