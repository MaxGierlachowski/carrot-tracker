import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, notFound, parse } from "@/server/http";
import * as banking from "@/server/repositories/banking";
import { deleteSession } from "@/server/services/banking/enableBanking";
import { recordId } from "@/shared/schemas";

/**
 * Disconnects a bank: ends the consent at Enable Banking (which closes it at
 * the bank) and forgets the connection. Imported transactions stay.
 */
export const DELETE = handle(async ({ params, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const adminPb = await getAdminPb();
  const conn = await banking.getConnectionSecrets(adminPb, parse(recordId, params.id));
  if (!conn || conn.trackerId !== trackerId) throw notFound("Bank connection not found");

  if (conn.sessionId) {
    // Best effort: an expired session is already gone at the bank.
    await deleteSession(conn.sessionId).catch((err) =>
      console.warn("[bank] could not close session:", err),
    );
  }
  await banking.removeConnection(adminPb, conn.id);
  return json({ success: true });
});
