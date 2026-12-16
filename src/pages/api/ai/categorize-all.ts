import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import { categorizeAll } from "@/server/services/ai/pipeline";
import { categorizeAllBody } from "@/shared/schemas";
import type { CategorizeAllResponse } from "@/shared/types";

/**
 * Re-categorizes every transaction of the tracker the user has not
 * confirmed, in pages. With `{ fresh: true }` the user's own choices are
 * decided anew as well. Transfer legs are skipped: money moved between the
 * user's own accounts is not spending.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);
  const { fresh } = await readBody(request, categorizeAllBody);

  const adminPb = await getAdminPb();
  const result: CategorizeAllResponse = await categorizeAll(
    locals.pb,
    adminPb,
    user.id,
    trackerId,
    {
      fresh,
    },
  );
  return json({ data: result });
});
