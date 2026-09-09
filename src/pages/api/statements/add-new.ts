import { z } from "zod";

import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { handle, json, readBody } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { lookupOrCreateMerchant } from "@/server/services/merchants/resolution";
import { categorySource, dateString, recordId, transactionType } from "@/shared/schemas";

const body = z.object({
  accountId: recordId.nullish(),
  transactions: z
    .array(
      z.object({
        type: transactionType,
        description: z.string().trim().min(1).max(500),
        amount: z.number().positive(),
        date: dateString,
        category: z.string().trim().min(1).max(100),
        categorySource: categorySource.default("keyword"),
      }),
    )
    .min(1)
    .max(500),
});

/** Imports the statement rows that had no existing counterpart. */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const { transactions, accountId } = await readBody(request, body);
  const adminPb = await getAdminPb();

  // Resolve merchants first: the cache in the resolver means repeated
  // descriptions in one file cost a single lookup.
  const rows = [];
  for (const t of transactions) {
    const merchant = await lookupOrCreateMerchant(adminPb, t.description);
    rows.push({
      trackerId,
      userId: user.id,
      type: t.type,
      description: t.description,
      amount: t.amount,
      category: t.category,
      categorySource: t.categorySource,
      date: t.date,
      accountId: accountId ?? null,
      merchantId: merchant?.id ?? null,
      reconciled: true,
    });
  }

  const result = await transactionsRepo.createMany(locals.pb, rows);
  return json({ data: result }, 201);
});
