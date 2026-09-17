import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound, readBody } from "@/server/http";
import { trips } from "@/server/repositories/misc";
import * as transactionsRepo from "@/server/repositories/transactions";
import { updateTripBody } from "@/shared/schemas";

/**
 * Loads the trip and confirms it belongs to the caller in the *active* tracker.
 *
 * Fetching by id alone only proved the collection rules let the caller see it,
 * which they do for every tracker they belong to -- so the inactive tracker's
 * trips were reachable by id. A miss answers 404 rather than 403 so ids stay
 * unenumerable.
 */
async function load(locals: App.Locals, cookies: Parameters<typeof getTrackerId>[0], id?: string) {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  if (!id) throw badRequest("Trip id is required");
  const trip = (await trips.listForUser(locals.pb, user.id, trackerId)).find((t) => t.id === id);
  if (!trip) throw notFound("Trip not found");
  return { trip };
}

/** The trip with its attached transactions resolved. */
export const GET = handle(async ({ params, locals, cookies }) => {
  const { trip } = await load(locals, cookies, params.id);
  // One query for the whole set, rather than the per-row lookups the
  // polymorphic join table used to need.
  const transactions = await transactionsRepo.getManyByIds(locals.pb, trip.transactionIds);
  return json({ data: { trip, transactions } });
});

export const PATCH = handle(async ({ params, request, locals, cookies }) => {
  const { trip } = await load(locals, cookies, params.id);
  const body = await readBody(request, updateTripBody);
  return json({ data: await trips.update(locals.pb, trip.id, body) });
});

export const DELETE = handle(async ({ params, locals, cookies }) => {
  const { trip } = await load(locals, cookies, params.id);
  await trips.remove(locals.pb, trip.id);
  return json({ success: true });
});
