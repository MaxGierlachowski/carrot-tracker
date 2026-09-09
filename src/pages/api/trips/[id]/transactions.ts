import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json, notFound, readBody } from "@/server/http";
import { trips } from "@/server/repositories/misc";
import { tripTransactionsBody } from "@/shared/schemas";

async function load(locals: App.Locals, cookies: Parameters<typeof getTrackerId>[0], id?: string) {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  if (!id) throw badRequest("Trip id is required");
  const trip = await trips.getById(locals.pb, id);
  if (!trip) throw notFound("Trip not found");
  return trip;
}

/** Attaches transactions to the trip. Re-adding one is a no-op. */
export const POST = handle(async ({ params, request, locals, cookies }) => {
  const trip = await load(locals, cookies, params.id);
  const { transactionIds } = await readBody(request, tripTransactionsBody);
  return json({ data: await trips.linkTransactions(locals.pb, trip.id, transactionIds) });
});

export const DELETE = handle(async ({ params, request, locals, cookies }) => {
  const trip = await load(locals, cookies, params.id);
  const { transactionIds } = await readBody(request, tripTransactionsBody);
  return json({ data: await trips.unlinkTransactions(locals.pb, trip.id, transactionIds) });
});
