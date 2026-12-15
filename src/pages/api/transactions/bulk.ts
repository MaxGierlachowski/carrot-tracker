import { requireTracker } from "@/server/auth";
import { handle, json, readBody } from "@/server/http";
import { runBulkAction } from "@/server/services/bulk";
import { bulkTransactionsBody } from "@/shared/schemas";

/**
 * Applies one action to up to 500 selected transactions:
 * `{ ids, action: "delete" | "setCategory" | "setAccount" | "assignTrip", value }`.
 * Every id must belong to the active tracker, or nothing changes (404).
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const body = await readBody(request, bulkTransactionsBody);
  const data = await runBulkAction({ pb: locals.pb, trackerId, userId: user.id }, body);
  return json({ data });
});
