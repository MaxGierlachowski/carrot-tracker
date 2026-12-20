import { handle, json, readBody } from "@/server/http";
import { loadBudget } from "@/server/loaders";
import * as budgets from "@/server/repositories/budgets";
import { detail } from "@/server/services/budgets";
import { updateBudgetBody } from "@/shared/schemas";

/** The budget with its status, gift list and counted bookings. */
export const GET = handle(async (ctx) => {
  const { trackerId, budget } = await loadBudget(ctx);
  return json({ data: await detail(ctx.locals.pb, trackerId, budget) });
});

export const PATCH = handle(async (ctx) => {
  const { budget } = await loadBudget(ctx);
  const body = await readBody(ctx.request, updateBudgetBody);
  return json({ data: await budgets.update(ctx.locals.pb, budget.id, body) });
});

export const DELETE = handle(async (ctx) => {
  const { budget } = await loadBudget(ctx);
  await budgets.remove(ctx.locals.pb, budget.id);
  return json({ success: true });
});
