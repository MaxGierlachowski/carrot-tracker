/**
 * Period totals and per-category spending.
 *
 * Shared by the dashboard routes and the MCP tools, so Claude and the summary
 * cards can never disagree about what was spent: both bring recurring series
 * up to date first, both leave transfers between own accounts out, and both
 * stop at today -- a payment that is only expected is not money spent. Future
 * occurrences are listed by `upcoming()` instead.
 */
import type PocketBase from "pocketbase";

import { buildCategoryDetail } from "@/lib/categoryDetail";
import type { CategoryDetail, CategoryTotal, DateString, Id, Summary } from "@/shared/types";

import * as accountsRepo from "../repositories/accounts";
import * as transactionsRepo from "../repositories/transactions";
import { todayIso } from "./banking/window";
import { materialize } from "./recurring";
import { detectTransfers } from "./transfers";

export interface ReportScope {
  trackerId: Id;
  userId: Id;
  startDate?: DateString;
  endDate?: DateString;
  accountId?: Id;
}

/** Sums in integer cents, so repeated addition cannot drift. */
const sumCents = (values: number[]): number =>
  values.reduce((total, n) => total + Math.round(n * 100), 0) / 100;

const cents = (n: number) => Math.round(n * 100);

/** The rows of a period, with recurring occurrences materialized and transfer
 *  legs identified. */
async function load(pb: PocketBase, scope: ReportScope, expand = false) {
  const { trackerId, userId, startDate, accountId } = scope;
  const endDate = countedUntil(scope.endDate);
  // With no range the view means "everything", so the series still has to be
  // brought up to date; materialize falls back to a bounded default window.
  await materialize(pb, trackerId, userId, startDate, endDate);

  const accounts = await accountsRepo.listForTracker(pb, trackerId);
  // Both directions, even when only expenses are aggregated: transfer pairing
  // needs the income leg to recognise a pair.
  const rows = await transactionsRepo.listAll(
    pb,
    { trackerId, startDate, endDate, accountId },
    { expand },
  );
  const { pairs, hiddenIds } = await detectTransfers(pb, trackerId, rows, accounts);
  return { rows, pairs, hiddenIds };
}

/**
 * The last day whose rows count: the requested end, but never past today.
 * Rows dated later are projections (some older versions generated them months
 * ahead) and stay out of every total until their date arrives.
 */
export function countedUntil(endDate?: DateString, today = todayIso()): DateString {
  return endDate && endDate < today ? endDate : today;
}

export async function summarize(pb: PocketBase, scope: ReportScope): Promise<Summary> {
  const { rows, pairs, hiddenIds } = await load(pb, scope);
  // Transfers between the user's own accounts are not income or spending.
  const counted = rows.filter((t) => !hiddenIds.has(t.id));

  const totalExpenses = sumCents(counted.filter((t) => t.type === "expense").map((t) => t.amount));
  const totalIncome = sumCents(counted.filter((t) => t.type === "income").map((t) => t.amount));

  return {
    totalIncome,
    totalExpenses,
    // Every pair is hidden from the totals, so this is the whole amount moved.
    transferAmount: sumCents(pairs.map((p) => p.amount)),
    balance: Math.round((totalIncome - totalExpenses) * 100) / 100,
    transactionCount: counted.length,
  };
}

/** Spending grouped by category, largest first. */
export async function spendingByCategory(
  pb: PocketBase,
  scope: ReportScope,
): Promise<{ categories: CategoryTotal[]; total: number }> {
  const { rows, hiddenIds } = await load(pb, scope);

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

  return { categories, total: grandTotal / 100 };
}

/**
 * One category's bookings, largest first, with its top accounts and merchants.
 * Counts exactly what `spendingByCategory` counts, so the drill-down adds up to
 * the bar it was opened from.
 */
export async function categoryDetail(
  pb: PocketBase,
  scope: ReportScope,
  category: string,
): Promise<CategoryDetail> {
  // Expanded: the list shows account names and merchant logos.
  const { rows, hiddenIds } = await load(pb, scope, true);
  return buildCategoryDetail(
    rows.filter((t) => !hiddenIds.has(t.id)),
    category,
  );
}
