import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { recordUserCorrection } from "@/server/services/ai/categorize";
import { recordId } from "@/shared/schemas";

const body = z.object({
  transactionId: recordId,
  correctedCategory: z.string().trim().min(1).max(100),
});

/** Records that the user overrode the AI, which feeds the accuracy dashboard. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactionId, correctedCategory } = await readBody(request, body);
  const adminPb = await getAdminPb();
  const result = await recordUserCorrection(adminPb, transactionId, correctedCategory);
  return json({ data: result });
});
