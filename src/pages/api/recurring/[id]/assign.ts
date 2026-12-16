import { requireTracker } from "@/server/auth";
import { found, handle, json, readBody } from "@/server/http";
import { loadSeries, routeId } from "@/server/loaders";
import * as transactionsRepo from "@/server/repositories/transactions";
import { assignToSeries } from "@/server/services/recurring";
import { assignRecurringBody } from "@/shared/schemas";

/** Adds a booking the matcher missed to the series in the path. */
export const POST = handle(async (ctx) => {
  const { trackerId } = await requireTracker(ctx.locals, ctx.cookies);
  const { transactionId } = await readBody(ctx.request, assignRecurringBody);
  const series = await loadSeries(ctx.locals.pb, trackerId, routeId(ctx));
  const row = found(
    await transactionsRepo.getInTracker(ctx.locals.pb, trackerId, transactionId),
    "Transaction not found",
  );
  const { replaced } = await assignToSeries(ctx.locals.pb, trackerId, row, series);
  return json({ success: true, replaced });
});
