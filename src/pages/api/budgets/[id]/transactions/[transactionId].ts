import { found, handle, json, parse, readBody } from "@/server/http";
import { loadBudget } from "@/server/loaders";
import * as budgets from "@/server/repositories/budgets";
import * as transactionsRepo from "@/server/repositories/transactions";
import { budgetAmountBody, recordId } from "@/shared/schemas";

/**
 * Counts only part of a booking, e.g. 100 of a 185 € dinner when friends pay
 * the rest back later. `amount: null` counts all of it again.
 */
export const PUT = handle(async (ctx) => {
  const { trackerId, budget } = await loadBudget(ctx);
  const transaction = found(
    await transactionsRepo.getInTracker(
      ctx.locals.pb,
      trackerId,
      parse(recordId, ctx.params.transactionId),
    ),
    "Transaction not found",
  );
  const { amount } = await readBody(ctx.request, budgetAmountBody);
  const part = amount === null || amount >= transaction.amount ? null : amount;
  return json({ data: await budgets.setAmount(ctx.locals.pb, budget, transaction.id, part) });
});
