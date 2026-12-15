import { isUniqueViolation } from "@/server/db/errors";
import { badRequest, conflict, handle, json, readBody } from "@/server/http";
import { loadAccount } from "@/server/loaders";
import * as accounts from "@/server/repositories/accounts";
import { updateAccountBody } from "@/shared/schemas";

export const PATCH = handle(async (ctx) => {
  const { account } = await loadAccount(ctx, { owner: true });
  const body = await readBody(ctx.request, updateAccountBody);
  try {
    return json({ data: await accounts.update(ctx.locals.pb, account.id, body) });
  } catch (err) {
    if (isUniqueViolation(err, "name")) {
      throw conflict("An account with that name already exists", "duplicate_name");
    }
    throw err;
  }
});

export const DELETE = handle(async (ctx) => {
  const { trackerId, account } = await loadAccount(ctx, { owner: true });

  // Transactions keep their history but lose the account reference, so the
  // tracker must always retain at least one account to assign new rows to.
  if ((await accounts.count(ctx.locals.pb, trackerId)) <= 1) {
    throw badRequest("A tracker must keep at least one account", "last_account");
  }

  await accounts.remove(ctx.locals.pb, account.id);
  return json({ success: true });
});
