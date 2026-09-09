import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { categorizeTransactions } from "@/server/services/ai/categorize";
import { recordId } from "@/shared/schemas";

const body = z.object({ transactionIds: z.array(recordId).min(1).max(100) });

/** Categorizes a specific set of transactions and writes the results back. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionIds } = await readBody(request, body);
  const adminPb = await getAdminPb();

  const results = await categorizeTransactions(
    locals.pb,
    adminPb,
    user.id,
    trackerId,
    transactionIds,
  );

  // A category the user set by hand is authoritative and is left alone.
  for (const r of results) {
    if (r.error || r.categorySource === "manual") continue;
    await transactionsRepo.update(locals.pb, r.id, {
      category: r.category,
      categorySource: r.categorySource,
    });
  }

  return json({ data: results });
});
