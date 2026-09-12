import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { badRequest, handle, json } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as transactionsRepo from "@/server/repositories/transactions";
import { materialize } from "@/server/services/recurring";
import { detectTransfers } from "@/server/services/transfers";

const cents = (n: number) => Math.round(n * 100);

/** Spending grouped by category, largest first. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const startDate = url.searchParams.get("startDate");
  const endDate = url.searchParams.get("endDate");
  if (!startDate || !endDate) throw badRequest("startDate and endDate are required");

  const accountParam = url.searchParams.get("accountId");
  const accountId = accountParam && accountParam !== "null" ? accountParam : undefined;

  await materialize(locals.pb, trackerId, user.id, startDate, endDate);

  const accounts = await accountsRepo.listForTracker(locals.pb, trackerId);
  const rows = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, type: "expense", startDate, endDate, accountId },
    { expand: false },
  );
  const { hiddenIds } = await detectTransfers(locals.pb, trackerId, rows, accounts);

  const totals = new Map<string, { cents: number; count: number }>();
  for (const t of rows) {
    if (hiddenIds.has(t.id)) continue;
    const entry = totals.get(t.category) ?? { cents: 0, count: 0 };
    entry.cents += cents(t.amount);
    entry.count += 1;
    totals.set(t.category, entry);
  }

  const grandTotal = [...totals.values()].reduce((s, v) => s + v.cents, 0);
  const categories = [...totals.entries()]
    .map(([category, v]) => ({
      category,
      amount: v.cents / 100,
      count: v.count,
      percentage: grandTotal ? Math.round((v.cents / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return json({ data: { categories, total: grandTotal / 100 } });
});
