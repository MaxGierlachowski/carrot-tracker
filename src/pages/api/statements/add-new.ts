import { suggestCategory } from "@/lib/matching-score";
import { requireTracker } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { found, handle, json, readBody } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as transactionsRepo from "@/server/repositories/transactions";
import { withoutExisting } from "@/server/services/importDedupe";
import { lookupOrCreateMerchant } from "@/server/services/merchants/resolution";
import { addStatementRowsBody } from "@/shared/schemas";
import type { CategorySource, ImportResult } from "@/shared/types";

/**
 * Where an imported row's category came from, decided here rather than taken
 * from the client: the keyword rules when they produce the same category,
 * otherwise the user's own choice on the review screen.
 */
function sourceOf(row: { type: string; description: string; category: string }): CategorySource {
  return suggestCategory(row.description, row.type === "income") === row.category
    ? "keyword"
    : "manual";
}

/**
 * Imports the statement rows that had no existing counterpart. Rows already
 * in the account (same date, amount and description) are skipped and counted,
 * so re-importing a file is harmless.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const { user, trackerId } = await requireTracker(locals, cookies);
  const { transactions, accountId } = await readBody(request, addStatementRowsBody);
  if (accountId) {
    found(await accountsRepo.getInTracker(locals.pb, trackerId, accountId), "Account not found");
  }

  const { fresh, skipped } = await withoutExisting(
    locals.pb,
    trackerId,
    accountId ?? null,
    transactions,
  );

  // Resolve merchants first: the cache in the resolver means repeated
  // descriptions in one file cost a single lookup.
  const adminPb = await getAdminPb();
  const rows = [];
  for (const t of fresh) {
    const merchant = await lookupOrCreateMerchant(adminPb, t.description);
    rows.push({
      trackerId,
      userId: user.id,
      type: t.type,
      description: t.description,
      amount: t.amount,
      category: t.category,
      categorySource: sourceOf(t),
      date: t.date,
      accountId: accountId ?? null,
      merchantId: merchant?.id ?? null,
      remittance: t.remittance ?? null,
      reconciled: true,
    });
  }

  const { created, skippedDuplicates } = await transactionsRepo.createMany(locals.pb, rows);
  const result: ImportResult = { created, skipped, skippedDuplicates };
  return json({ data: result }, 201);
});
