import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { isUniqueViolation } from "@/server/db/errors";
import { conflict, handle, json, readBody } from "@/server/http";
import * as accounts from "@/server/repositories/accounts";
import { createAccountBody } from "@/shared/schemas";

export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  return json({ data: await accounts.listForTracker(locals.pb, trackerId) });
});

export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const body = await readBody(request, createAccountBody);
  try {
    return json({ data: await accounts.create(locals.pb, trackerId, body) }, 201);
  } catch (err) {
    if (isUniqueViolation(err, "name")) {
      throw conflict("An account with that name already exists", "duplicate_name");
    }
    throw err;
  }
});
