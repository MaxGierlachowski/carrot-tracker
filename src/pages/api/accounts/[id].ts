import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { isUniqueViolation } from "@/server/db/errors";
import { badRequest, conflict, handle, json, notFound, readBody } from "@/server/http";
import * as accounts from "@/server/repositories/accounts";
import { updateAccountBody } from "@/shared/schemas";

/**
 * Confirms the account belongs to the caller's active tracker.
 *
 * It used to fetch by id and check only that the caller owned the *cookie*
 * tracker, and the collection rules admit every tracker the caller belongs to,
 * so an owner of two trackers could rename or delete the inactive one's
 * accounts by id. The lookup is scoped to the tracker instead, and a miss
 * answers 404 rather than 403 so ids stay unenumerable.
 */
async function requireOwnAccount(
  locals: App.Locals,
  cookies: Parameters<typeof getTrackerId>[0],
  id: string,
) {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });
  const account = (await accounts.listForTracker(locals.pb, trackerId)).find((a) => a.id === id);
  if (!account) throw notFound("Account not found");
  return { trackerId };
}

export const PATCH = handle(async ({ params, request, locals, cookies }) => {
  const id = params.id;
  if (!id) throw badRequest("Account id is required");
  await requireOwnAccount(locals, cookies, id);

  const body = await readBody(request, updateAccountBody);
  try {
    return json({ data: await accounts.update(locals.pb, id, body) });
  } catch (err) {
    if (isUniqueViolation(err, "name")) {
      throw conflict("An account with that name already exists", "duplicate_name");
    }
    throw err;
  }
});

export const DELETE = handle(async ({ params, locals, cookies }) => {
  const id = params.id;
  if (!id) throw badRequest("Account id is required");
  const { trackerId } = await requireOwnAccount(locals, cookies, id);

  // Transactions keep their history but lose the account reference, so the
  // tracker must always retain at least one account to assign new rows to.
  if ((await accounts.count(locals.pb, trackerId)) <= 1) {
    throw badRequest("A tracker must keep at least one account", "last_account");
  }

  await accounts.remove(locals.pb, id);
  return json({ success: true });
});
