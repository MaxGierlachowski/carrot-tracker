import { handle, json, readBody } from "@/server/http";
import { loadBudget } from "@/server/loaders";
import * as budgets from "@/server/repositories/budgets";
import { createBudgetItemBody } from "@/shared/schemas";

/** Adds a planned purchase to the budget's list. */
export const POST = handle(async (ctx) => {
  const { trackerId, budget } = await loadBudget(ctx);
  const body = await readBody(ctx.request, createBudgetItemBody);
  return json({ data: await budgets.createItem(ctx.locals.pb, trackerId, budget.id, body) }, 201);
});
