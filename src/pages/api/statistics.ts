import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as transactionsRepo from "@/server/repositories/transactions";
import { defaultWindow, materialize } from "@/server/services/recurring";
import { countedUntil } from "@/server/services/reports";
import { detectTransfers } from "@/server/services/transfers";
import type { CostCategory, CostPoint, Statistics, Transaction } from "@/shared/types";

const cents = (n: number) => Math.round(n * 100);
const toMoney = (c: number) => c / 100;

/** Bucket key for a date: the day itself, or its month. */
const bucketOf = (date: string, granularity: "days" | "months") =>
  granularity === "days" ? date : date.slice(0, 7);

/** Totals per bucket for one transaction type, oldest bucket first. */
function pointsFor(
  rows: Transaction[],
  type: Transaction["type"],
  granularity: "days" | "months",
): CostPoint[] {
  const buckets = new Map<string, number>();
  for (const t of rows) {
    if (t.type !== type) continue;
    const key = bucketOf(t.date, granularity);
    buckets.set(key, (buckets.get(key) ?? 0) + cents(t.amount));
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, c]) => ({ date, amount: toMoney(c) }));
}

const categoryFor = (rows: Transaction[], granularity: "days" | "months"): CostCategory => ({
  expenses: pointsFor(rows, "expense", granularity),
  income: pointsFor(rows, "income", granularity),
});

/** Spending over time, split into recurring and one-off cost. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const granularity = url.searchParams.get("granularity");
  if (granularity !== "days" && granularity !== "months") {
    throw badRequest("granularity must be 'days' or 'months'");
  }

  // The page's date filter starts empty, so a missing range means "everything"
  // rather than a bad request; it used to answer 400 and the page showed only
  // an error until the user picked a range.
  const fallback = defaultWindow();
  const startDate = url.searchParams.get("startDate") || fallback.start;
  // Future rows are projections, not spending: the same cut the summary uses.
  const endDate = countedUntil(url.searchParams.get("endDate") || fallback.end);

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

  // A row of a recurring series is fixed cost; anything else varies.
  const statistics: Statistics = {
    static: categoryFor(
      counted.filter((t) => t.recurringId),
      granularity,
    ),
    dynamic: categoryFor(
      counted.filter((t) => !t.recurringId),
      granularity,
    ),
    granularity,
  };
  return json({ data: statistics });
});
