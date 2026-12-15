import { requireUser } from "@/server/auth";
import { handle, json, notFound, parse } from "@/server/http";
import * as apiTokens from "@/server/repositories/apiTokens";
import { recordId } from "@/shared/schemas";

/** Revokes a token. The collection rule limits this to the token's owner. */
export const DELETE = handle(async ({ params, locals }) => {
  const user = requireUser(locals);
  const id = parse(recordId, params.id);
  const owned = await apiTokens.listForUser(locals.pb, user.id);
  if (!owned.some((t) => t.id === id)) throw notFound("Token not found");
  await apiTokens.remove(locals.pb, id);
  return json({ success: true });
});
