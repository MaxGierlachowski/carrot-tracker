import { handle, json, readBody } from "@/server/http";
import { loadBudget, requireTransactionsInTracker } from "@/server/loaders";
import * as budgets from "@/server/repositories/budgets";
import { budgetTransactionsBody } from "@/shared/schemas";

/** Counts bookings in this budget. Re-adding one is a no-op. */
export const POST = handle(async (ctx) => {
  const { trackerId, budget } = await loadBudget(ctx);
  const { transactionIds } = await readBody(ctx.request, budgetTransactionsBody);
  await requireTransactionsInTracker(ctx.locals.pb, trackerId, transactionIds);
  return json({ data: await budgets.include(ctx.locals.pb, budget.id, transactionIds) });
});

/** Takes bookings out, including ones that count through their category. */
export const DELETE = handle(async (ctx) => {
  const { trackerId, budget } = await loadBudget(ctx);
  const { transactionIds } = await readBody(ctx.request, budgetTransactionsBody);
  await requireTransactionsInTracker(ctx.locals.pb, trackerId, transactionIds);
  return json({ data: await budgets.exclude(ctx.locals.pb, budget.id, transactionIds) });
});
