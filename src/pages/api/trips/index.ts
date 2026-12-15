import { requireTracker } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import * as trips from "@/server/repositories/trips";
import { createTripBody } from "@/shared/schemas";

/** Every trip in the active tracker, shared by all its members. */
export const GET = handle(async ({ locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  return json({ data: await trips.listForTracker(locals.pb, trackerId, user.id) });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const body = await readBody(request, createTripBody);
  return json({ data: await trips.create(locals.pb, user.id, trackerId, body) }, 201);
});
