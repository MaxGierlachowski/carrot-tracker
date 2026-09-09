import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as transactionsRepo from "@/server/repositories/transactions";
import { materialize } from "@/server/services/recurring";
import { detectTransfers } from "@/server/services/transfers";

/** Sums in integer cents, so repeated addition cannot drift. */
const sumCents = (values: number[]): number =>
  values.reduce((total, n) => total + Math.round(n * 100), 0) / 100;

export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const startDate = url.searchParams.get("startDate") ?? undefined;
  const endDate = url.searchParams.get("endDate") ?? undefined;
  const accountParam = url.searchParams.get("accountId");
  const accountId = accountParam && accountParam !== "null" ? accountParam : undefined;

  if (startDate && endDate) {
    await materialize(locals.pb, trackerId, user.id, startDate, endDate);
  }

  const accounts = await accountsRepo.listForTracker(locals.pb, trackerId);
  const rows = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, startDate, endDate, accountId },
    { expand: false },
  );

  // Transfers between the user's own accounts are not income or spending.
  const { hiddenIds } = await detectTransfers(locals.pb, trackerId, rows, accounts);
  const counted = rows.filter((t) => !hiddenIds.has(t.id));

  const totalExpenses = sumCents(counted.filter((t) => t.type === "expense").map((t) => t.amount));
  const totalIncome = sumCents(counted.filter((t) => t.type === "income").map((t) => t.amount));

  return json({
    data: {
      totalIncome,
      totalExpenses,
      balance: Math.round((totalIncome - totalExpenses) * 100) / 100,
      transactionCount: counted.length,
    },
  });
});
