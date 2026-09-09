import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { lookupOrCreateMerchant } from "@/server/services/merchants/resolution";
import { recordId } from "@/shared/schemas";

const body = z.object({
  matches: z
    .array(
      z.object({
        transactionId: recordId,
        description: z.string().max(500).optional(),
        amount: z.number().positive().optional(),
      }),
    )
    .min(1)
    .max(500),
});

/**
 * Marks statement rows that matched an existing transaction as reconciled, and
 * attaches the merchant resolved from the statement description.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { matches } = await readBody(request, body);
  const adminPb = await getAdminPb();

  let updated = 0;
  for (const match of matches) {
    const merchant = match.description
      ? await lookupOrCreateMerchant(adminPb, match.description)
      : null;

    await transactionsRepo.update(locals.pb, match.transactionId, {
      reconciled: true,
      ...(match.amount !== undefined ? { amount: match.amount } : {}),
      ...(merchant ? { merchantId: merchant.id } : {}),
    });
    updated += 1;
  }

  return json({ data: { updated } });
});
