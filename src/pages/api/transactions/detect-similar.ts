import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json, notFound, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { findSimilar } from "@/server/services/recurring";
import { recordId } from "@/shared/schemas";

const body = z.object({ transactionId: recordId });

/**
 * Finds other transactions that look like the same recurring charge -- same
 * payee by merchant key, similar amount, in no series yet -- so the
 * conversion dialog can offer to fold them into one series.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionId } = await readBody(request, body);
  const [source] = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, ids: [transactionId] },
    { limit: 1 },
  );
  if (!source) throw notFound("Transaction not found");

  const similar = await findSimilar(locals.pb, trackerId, source);
  return json({ data: { source, similar } });
});
