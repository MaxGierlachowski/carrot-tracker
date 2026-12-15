import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, notFound, parse } from "@/server/http";
import * as banking from "@/server/repositories/banking";
import { syncConnection } from "@/server/services/banking/sync";
import { recordId } from "@/shared/schemas";

/** Syncs one connection now. Any member may; it only reads what was consented to. */
export const POST = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const adminPb = await getAdminPb();
  const conn = await banking.getConnectionSecrets(adminPb, parse(recordId, params.id));
  if (!conn || conn.trackerId !== trackerId) throw notFound("Bank connection not found");

  return json({ data: await syncConnection(conn.id) });
});
