import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { categorizeTransactions } from "@/server/services/ai/pipeline";
import { categorizeBody } from "@/shared/schemas";
import type { CategorizationResult, CategorizeResponse } from "@/shared/types";

/**
 * Categorizes these transactions and writes the results back. Confirmed rows
 * (set or accepted by the user) are left out of the answer and untouched.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionIds } = await readBody(request, categorizeBody);
  const adminPb = await getAdminPb();
  const { rows, decisions, aiStatus } = await categorizeTransactions(
    locals.pb,
    adminPb,
    user.id,
    trackerId,
    transactionIds,
  );

  const results: CategorizationResult[] = decisions.map((d, i) => ({
    id: rows[i]!.id,
    category: d.category,
    categorySource: d.categorySource,
    categoryStatus: d.status,
    source: d.source,
    confidence: d.confidence,
    reason: d.reason,
    merchantName: d.merchant.key ? d.merchant.name : null,
    merchantDomain: d.merchant.domain,
  }));
  const body: CategorizeResponse = { results, aiStatus };
  return json({ data: body });
});
