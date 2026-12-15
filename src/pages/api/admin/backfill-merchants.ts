import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, handle, json, parse } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { backfillMerchants } from "@/server/services/merchants/backfill";
import { merchantBackfillBody } from "@/shared/schemas";
import type { MerchantBackfillResult, MerchantBackfillStatus } from "@/shared/types";

/** How many rows still have no merchant attached. */
export const GET = handle(async ({ locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  const [total, remaining] = await Promise.all([
    transactionsRepo.count(locals.pb, { trackerId }),
    transactionsRepo.count(locals.pb, { trackerId, merchantId: null }),
  ]);
  const data: MerchantBackfillStatus = { total, remaining, done: total - remaining };
  return json({ data });
});

/**
 * Resolves merchants for every row of the tracker in one run: links rows,
 * merges spellings by merchant key, fills in brand names, domains and logos.
 * Rows whose description names nothing usable stay without a merchant.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id, { owner: true });

  // The body is optional: the panel posts nothing.
  const text = await request.text();
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : undefined;
  } catch {
    throw badRequest("Invalid JSON body");
  }
  const { useAi } = parse(merchantBackfillBody, raw);
  const adminPb = await getAdminPb();
  const data: MerchantBackfillResult = await backfillMerchants(locals.pb, adminPb, trackerId, {
    useAi,
  });
  return json({ data });
});
