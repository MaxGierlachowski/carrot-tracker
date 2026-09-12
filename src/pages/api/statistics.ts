import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as transactionsRepo from "@/server/repositories/transactions";
import { materialize } from "@/server/services/recurring";
import { detectTransfers } from "@/server/services/transfers";
import type { Transaction } from "@/shared/types";

const cents = (n: number) => Math.round(n * 100);
const toMoney = (c: number) => c / 100;

/** Bucket key for a date: the day itself, or its month. */
const bucketOf = (date: string, granularity: "days" | "months") =>
  granularity === "days" ? date : date.slice(0, 7);

function seriesFor(rows: Transaction[], granularity: "days" | "months") {
  const buckets = new Map<string, { expenses: number; income: number }>();
  for (const t of rows) {
    const key = bucketOf(t.date, granularity);
    const entry = buckets.get(key) ?? { expenses: 0, income: 0 };
    if (t.type === "expense") entry.expenses += cents(t.amount);
    else entry.income += cents(t.amount);
    buckets.set(key, entry);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      expenses: toMoney(v.expenses),
      income: toMoney(v.income),
    }));
}

/** Spending over time, with the equivalent figures for the preceding period. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");
  const granularity = url.searchParams.get("granularity");
  if (!startDate || !endDate) throw badRequest("startDate and endDate are required");
  if (granularity !== "days" && granularity !== "months") {
    throw badRequest("granularity must be 'days' or 'months'");
  }

  const accountParam = url.searchParams.get("accountId");
  const accountId = accountParam && accountParam !== "null" ? accountParam : undefined;

  await materialize(locals.pb, trackerId, user.id, startDate, endDate);

  const accounts = await accountsRepo.listForTracker(locals.pb, trackerId);
  const rows = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, startDate, endDate, accountId },
    { expand: false },
  );
  const { hiddenIds } = await detectTransfers(locals.pb, trackerId, rows, accounts);
  const counted = rows.filter((t) => !hiddenIds.has(t.id));

  const totalExpenses = toMoney(
    counted.filter((t) => t.type === "expense").reduce((s, t) => s + cents(t.amount), 0),
  );
  const totalIncome = toMoney(
    counted.filter((t) => t.type === "income").reduce((s, t) => s + cents(t.amount), 0),
  );

  return json({
    data: {
      series: seriesFor(counted, granularity),
      totals: { expenses: totalExpenses, income: totalIncome },
      granularity,
    },
  });
});
