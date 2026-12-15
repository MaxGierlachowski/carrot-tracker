import { handle, json, readBody } from "@/server/http";
import { loadTrip } from "@/server/loaders";
import * as transactionsRepo from "@/server/repositories/transactions";
import * as trips from "@/server/repositories/trips";
import { updateTripBody } from "@/shared/schemas";

/** The trip with its attached transactions resolved. */
export const GET = handle(async (ctx) => {
  const { trackerId, trip } = await loadTrip(ctx);
  // Only the rows of this tracker: a trip's relation could predate scoping.
  const ids = await transactionsRepo.idsInTracker(ctx.locals.pb, trackerId, trip.transactionIds);
  const transactions = await transactionsRepo.getManyByIds(ctx.locals.pb, [...ids]);
  return json({ data: { trip, transactions } });
});

export const PATCH = handle(async (ctx) => {
  const { trip } = await loadTrip(ctx);
  const body = await readBody(ctx.request, updateTripBody);
  return json({ data: await trips.update(ctx.locals.pb, trip.id, body) });
});

export const DELETE = handle(async (ctx) => {
  const { trip } = await loadTrip(ctx);
  await trips.remove(ctx.locals.pb, trip.id);
  return json({ success: true });
});
