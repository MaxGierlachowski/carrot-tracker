import type { APIContext } from "astro";

import { forbidden, found, handle, json, parse, readBody } from "@/server/http";
import { loadBudget, requireTransactionsInTracker } from "@/server/loaders";
import * as budgets from "@/server/repositories/budgets";
import { recordId, updateBudgetItemBody } from "@/shared/schemas";

async function loadItem(ctx: APIContext) {
  const { trackerId, budget } = await loadBudget(ctx);
  const item = await budgets.getItemInTracker(
    ctx.locals.pb,
    trackerId,
    parse(recordId, ctx.params.itemId),
  );
  const owned = found(item?.budgetId === budget.id ? item : null, "Item not found");
  if (owned.isHidden)
    throw forbidden("This item is a surprise. Only the person who planned it can change it.");
  return { trackerId, budget, item: owned };
}

/** Edits an item; `transactionIds` replaces the bookings that paid for it. */
export const PATCH = handle(async (ctx) => {
  const { trackerId, budget, item } = await loadItem(ctx);
  const body = await readBody(ctx.request, updateBudgetItemBody);
  if (body.transactionIds?.length) {
    await requireTransactionsInTracker(ctx.locals.pb, trackerId, body.transactionIds);
    // A booking that paid for an item counts for the budget too.
    await budgets.include(ctx.locals.pb, budget.id, body.transactionIds);
  }
  return json({ data: await budgets.updateItem(ctx.locals.pb, item.id, body) });
});

export const DELETE = handle(async (ctx) => {
  const { item } = await loadItem(ctx);
  await budgets.removeItem(ctx.locals.pb, item.id);
  return json({ success: true });
});
