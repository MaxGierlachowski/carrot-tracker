import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { acceptSuggestions } from "@/server/services/ai/feedback";
import { acceptCategoriesBody } from "@/shared/schemas";
import type { CorrectionResult } from "@/shared/types";

/** The user accepts the suggested categories of these rows as they are. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionIds } = await readBody(request, acceptCategoriesBody);
  const adminPb = await getAdminPb();
  const result: CorrectionResult = await acceptSuggestions(
    locals.pb,
    adminPb,
    trackerId,
    user.id,
    transactionIds,
  );
  return json({ data: result });
});
