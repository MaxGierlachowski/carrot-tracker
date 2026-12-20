/**
 * The statistics drill-down for one category: its bookings largest first and
 * where the money went, by account and by merchant. Pure and client-safe, so
 * the native app can build the same view from the same rows.
 */
import type { CategoryDetail, CategoryShare, Transaction } from "@/shared/types";

const cents = (n: number) => Math.round(n * 100);

const percentOf = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : 0;

interface Group {
  id: string | null;
  name: string;
  cents: number;
  count: number;
}

/** Sums rows per key, largest first, with each group's share of `totalCents`. */
function rank(
  rows: Transaction[],
  keyOf: (t: Transaction) => { key: string; id: string | null; name: string },
  totalCents: number,
): CategoryShare[] {
  const groups = new Map<string, Group>();
  for (const t of rows) {
    const { key, id, name } = keyOf(t);
    const group = groups.get(key) ?? { id, name, cents: 0, count: 0 };
    group.cents += cents(t.amount);
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((a, b) => b.cents - a.cents)
    .map((g) => ({
      id: g.id,
      name: g.name,
      amount: g.cents / 100,
      count: g.count,
      percentage: percentOf(g.cents, totalCents),
    }));
}

const accountOf = (t: Transaction) => ({
  key: t.accountId ?? "",
  id: t.accountId,
  name: t.accountName ?? "No account",
});

// Without a merchant the description is the best name there is; case and
// spacing differ between banks, so they do not split a group.
function merchantOf(t: Transaction) {
  if (t.merchant) return { key: `m:${t.merchant.id}`, id: t.merchant.id, name: t.merchant.name };
  const name = t.description.trim().replace(/\s+/g, " ");
  return { key: `d:${name.toLowerCase()}`, id: null, name: name || "No description" };
}

/**
 * Builds the detail of `category` from the counted rows of a period (transfers
 * already left out). Income is ignored; other categories only count towards
 * the share.
 */
export function buildCategoryDetail(counted: Transaction[], category: string): CategoryDetail {
  const expenses = counted.filter((t) => t.type === "expense");
  const rows = expenses.filter((t) => t.category === category);
  const totalCents = rows.reduce((sum, t) => sum + cents(t.amount), 0);
  const allCents = expenses.reduce((sum, t) => sum + cents(t.amount), 0);

  return {
    category,
    total: totalCents / 100,
    count: rows.length,
    percentage: percentOf(totalCents, allCents),
    transactions: [...rows].sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date)),
    accounts: rank(rows, accountOf, totalCents),
    merchants: rank(rows, merchantOf, totalCents),
  };
}
