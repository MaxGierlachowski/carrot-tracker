import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { batchFetchMerchantLogos } from "@/server/services/merchants/logos";
import { lookupOrCreateMerchant } from "@/server/services/merchants/resolution";

/** Rows processed per request, so a large tracker is backfilled incrementally. */
const BATCH_SIZE = 50;

/** How many rows still have no merchant attached. */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const [total, remaining] = await Promise.all([
    transactionsRepo.count(locals.pb, { trackerId }),
    transactionsRepo.count(locals.pb, { trackerId, merchantId: null }),
  ]);

  return json({ data: { total, remaining, done: total - remaining } });
});

/** Attaches merchants to the next batch of rows that have none. */
export const POST = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const page = await transactionsRepo.list(
    locals.pb,
    { trackerId, merchantId: null },
    { perPage: BATCH_SIZE, sort: "created", expand: false },
  );

  const adminPb = await getAdminPb();
  const created: Array<{ id: string; name: string; domain: string | null }> = [];
  const errors: string[] = [];
  let updated = 0;

  for (const t of page.items) {
    try {
      const merchant = await lookupOrCreateMerchant(adminPb, t.description);
      if (!merchant) continue;
      await transactionsRepo.update(locals.pb, t.id, { merchantId: merchant.id });
      updated += 1;
      if (merchant.isNew) {
        created.push({ id: merchant.id, name: merchant.name, domain: merchant.domain });
      }
    } catch (err) {
      // One unresolvable description must not abandon the rest of the batch.
      errors.push(`${t.description}: ${err instanceof Error ? err.message : "failed"}`);
    }
  }

  // Logos are cosmetic, so a failure here must not fail the backfill.
  let logosFetched = 0;
  if (created.length) {
    try {
      const results = await batchFetchMerchantLogos(adminPb, created);
      logosFetched = results.filter((r) => r.success).length;
    } catch (err) {
      console.error("[backfill] logo fetch failed:", err);
    }
  }

  const remaining = await transactionsRepo.count(locals.pb, { trackerId, merchantId: null });
  return json({
    data: {
      processed: page.items.length,
      updated,
      failed: errors.length,
      newMerchants: created.length,
      logosFetched,
      remaining,
      isComplete: remaining === 0,
      errors,
    },
  });
});
