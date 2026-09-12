import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json } from "@/server/http";
import { transferLinks } from "@/server/repositories/misc";
import * as transactionsRepo from "@/server/repositories/transactions";
import { categorizeTransactions } from "@/server/services/ai/categorize";

/** The model is asked about this many transactions per request. */
const BATCH_SIZE = 100;

/**
 * Re-categorizes every transaction in the tracker.
 *
 * Transfer legs are skipped: money moved between the user's own accounts is not
 * spending and has no meaningful category.
 */
export const POST = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const adminPb = await getAdminPb();

  const links = await transferLinks.listForTracker(locals.pb, trackerId);
  const skip = new Set(links.flatMap((l) => [l.expenseId, l.incomeId]));

  const all = await transactionsRepo.listAll(locals.pb, { trackerId }, { expand: false });
  const targets = all.filter((t) => !skip.has(t.id) && t.categorySource !== "manual");

  let processed = 0;
  let updated = 0;

  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = targets.slice(i, i + BATCH_SIZE);
    const results = await categorizeTransactions(
      locals.pb,
      adminPb,
      user.id,
      trackerId,
      batch.map((t) => t.id),
    );
    processed += batch.length;

    for (const r of results) {
      if (r.error || r.categorySource === "manual") continue;
      await transactionsRepo.update(locals.pb, r.id, {
        category: r.category,
        categorySource: r.categorySource,
      });
      updated += 1;
    }
  }

  return json({ data: { processed, updated, skipped: all.length - targets.length } });
});
