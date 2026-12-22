/**
 * The statistics drill-down for one category: its bookings largest first and
 * where the money went, by account and by merchant. Pure and client-safe, so
 * the native app can build the same view from the same rows.
 */
import { t } from "@/lib/i18n";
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
  keyOf: (tx: Transaction) => { key: string; id: string | null; name: string },
  totalCents: number,
): CategoryShare[] {
  const groups = new Map<string, Group>();
  for (const tx of rows) {
    const { key, id, name } = keyOf(tx);
    const group = groups.get(key) ?? { id, name, cents: 0, count: 0 };
    group.cents += cents(tx.amount);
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

const accountOf = (tx: Transaction) => ({
  key: tx.accountId ?? "",
  id: tx.accountId,
  name: tx.accountName ?? t("No account"),
});

// Without a merchant the description is the best name there is; case and
// spacing differ between banks, so they do not split a group.
function merchantOf(tx: Transaction) {
  if (tx.merchant)
    return { key: `m:${tx.merchant.id}`, id: tx.merchant.id, name: tx.merchant.name };
  const name = tx.description.trim().replace(/\s+/g, " ");
  return { key: `d:${name.toLowerCase()}`, id: null, name: name || t("No description") };
}

/**
 * Builds the detail of `category` from the counted rows of a period (transfers
 * already left out). Income is ignored; other categories only count towards
 * the share.
 */
export function buildCategoryDetail(counted: Transaction[], category: string): CategoryDetail {
  const expenses = counted.filter((tx) => tx.type === "expense");
  const rows = expenses.filter((tx) => tx.category === category);
  const totalCents = rows.reduce((sum, tx) => sum + cents(tx.amount), 0);
  const allCents = expenses.reduce((sum, tx) => sum + cents(tx.amount), 0);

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
