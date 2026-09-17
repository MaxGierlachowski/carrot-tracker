import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { handle, json } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as transactionsRepo from "@/server/repositories/transactions";
import { defaultWindow, materialize } from "@/server/services/recurring";
import { detectTransfers } from "@/server/services/transfers";

const cents = (n: number) => Math.round(n * 100);

/** Spending grouped by category, largest first. */
export const GET = handle(async ({ locals, cookies, url }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  // The statistics page's date filter starts empty, so a missing range means
  // the same bounded default `/api/statistics` uses rather than a bad request.
  // It used to answer 400 and the card rendered the error instead of a chart.
  const fallback = defaultWindow();
  const startDate = url.searchParams.get("startDate") || fallback.start;
  const endDate = url.searchParams.get("endDate") || fallback.end;

  const accountParam = url.searchParams.get("accountId");
  const accountId = accountParam && accountParam !== "null" ? accountParam : undefined;

  await materialize(locals.pb, trackerId, user.id, startDate, endDate);

  const accounts = await accountsRepo.listForTracker(locals.pb, trackerId);
  // Both directions, even though only expenses are aggregated: transfer pairing
  // needs the income leg to recognise a pair. Reading expenses alone left every
  // transfer unpaired, so its expense leg counted as category spending while
  // `/api/summary` and `/api/statistics` excluded it -- three different totals.
  const rows = await transactionsRepo.listAll(
    locals.pb,
    { trackerId, startDate, endDate, accountId },
    { expand: false },
  );
  const { hiddenIds } = await detectTransfers(locals.pb, trackerId, rows, accounts);

  const totals = new Map<string, { cents: number; count: number }>();
  for (const t of rows) {
    if (t.type !== "expense" || hiddenIds.has(t.id)) continue;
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
