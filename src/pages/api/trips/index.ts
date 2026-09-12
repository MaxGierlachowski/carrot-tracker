import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import { trips } from "@/server/repositories/misc";
import { createTripBody } from "@/shared/schemas";

export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  return json({ data: await trips.listForUser(locals.pb, user.id, trackerId) });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  const body = await readBody(request, createTripBody);
  return json({ data: await trips.create(locals.pb, user.id, trackerId, body) }, 201);
});
