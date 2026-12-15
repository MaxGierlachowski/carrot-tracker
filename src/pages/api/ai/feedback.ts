import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, notFound, readBody } from "@/server/http";
import { confirmCategories } from "@/server/services/ai/feedback";
import { aiFeedbackBody } from "@/shared/schemas";
import type { CorrectionResult } from "@/shared/types";

/**
 * The user overrode a category. Sets it, confirms the row, learns a rule for
 * the merchant and records the correction for AI accuracy.
 *
 * The row is looked up through the user's own client and the active tracker,
 * so an id from another tracker is a 404 rather than a write.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionId, correctedCategory } = await readBody(request, aiFeedbackBody);
  const adminPb = await getAdminPb();
  const result: CorrectionResult = await confirmCategories(
    locals.pb,
    adminPb,
    trackerId,
    [{ id: transactionId, category: correctedCategory }],
    user.id,
  );
  if (!result.confirmed.length) throw notFound("Transaction not found");
  return json({ data: { recorded: true, ...result } });
});
