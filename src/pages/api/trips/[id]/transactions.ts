import { handle, json, readBody } from "@/server/http";
import { loadTrip, requireTransactionsInTracker } from "@/server/loaders";
import * as trips from "@/server/repositories/trips";
import { tripTransactionsBody } from "@/shared/schemas";

/** Attaches transactions to the trip. Re-adding one is a no-op. */
export const POST = handle(async (ctx) => {
  const { trackerId, trip } = await loadTrip(ctx);
  const { transactionIds } = await readBody(ctx.request, tripTransactionsBody);
  await requireTransactionsInTracker(ctx.locals.pb, trackerId, transactionIds);
  return json({ data: await trips.linkTransactions(ctx.locals.pb, trip.id, transactionIds) });
});

/** Detaches transactions. Ids not on the trip are ignored. */
export const DELETE = handle(async (ctx) => {
  const { trip } = await loadTrip(ctx);
  const { transactionIds } = await readBody(ctx.request, tripTransactionsBody);
  return json({ data: await trips.unlinkTransactions(ctx.locals.pb, trip.id, transactionIds) });
});
