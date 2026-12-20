import { requireTracker } from "@/server/auth";
import { found, handle, json, parse } from "@/server/http";
import * as transactionsRepo from "@/server/repositories/transactions";
import { check } from "@/server/services/budgets";
import { budgetCheckQuery } from "@/shared/schemas";

/** After saving a booking: the budgets it counts for, and ones it might belong to. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const { trackerId } = await requireTracker(locals, cookies);
  const { transactionId } = parse(budgetCheckQuery, Object.fromEntries(url.searchParams));
  const transaction = found(
    await transactionsRepo.getInTracker(locals.pb, trackerId, transactionId),
    "Transaction not found",
  );
  return json({ data: await check(locals.pb, trackerId, transaction) });
});
