/**
 * Internal transfer detection.
 *
 * Money moved between two of the user's own accounts shows up twice, as an
 * expense on one and an income on the other. Both legs are hidden from totals
 * and paired in the UI instead.
 *
 * The scoring is pure and lives in `@/lib/transfer-scoring`. This module
 * supplies the stored links and works on the normalized `Transaction` shape.
 */
import type PocketBase from "pocketbase";

import { computeConfidence, dateDifference, descriptionSimilarity } from "@/lib/transfer-scoring";
import type { Account, Id, Transaction, TransferPair } from "@/shared/types";

import * as transferLinks from "../repositories/transferLinks";

/** A pair must be within this many days and score at least this to auto-match. */
const MAX_DAY_GAP = 2;
const MIN_CONFIDENCE = 80;

const normalizeIban = (text: string): string => text.replace(/\s+/g, "").toUpperCase();

export interface TransferResult {
  pairs: TransferPair[];
  /** Ids to hide from lists and totals: every leg of every active pair. */
  hiddenIds: Set<Id>;
}

export async function detectTransfers(
  pb: PocketBase,
  trackerId: Id,
  transactions: readonly Transaction[],
  accounts: readonly Account[],
): Promise<TransferResult> {
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const byId = new Map(transactions.map((t) => [t.id, t]));

  const links = await transferLinks.listForTracker(pb, trackerId);

  const pairs: TransferPair[] = [];
  /** Any transaction already in a link, active or unlinked, is out of the
   *  running: an unlinked pair must not be re-suggested immediately. */
  const spokenFor = new Set<Id>();

  for (const link of links) {
    spokenFor.add(link.expenseId);
    spokenFor.add(link.incomeId);
    if (link.status !== "active") continue;

    const expense = byId.get(link.expenseId);
    const income = byId.get(link.incomeId);
    if (!expense || !income) continue;

    pairs.push({
      linkId: link.id,
      expenseId: expense.id,
      incomeId: income.id,
      amount: income.amount,
      fromAccountId: expense.accountId,
      toAccountId: income.accountId,
      fromAccountName: expense.accountId ? (accountName.get(expense.accountId) ?? null) : null,
      toAccountName: income.accountId ? (accountName.get(income.accountId) ?? null) : null,
      confidence: link.confidence,
      matchedBy: link.matchedBy,
      expenseDate: expense.date,
      incomeDate: income.date,
      expenseDescription: expense.description,
      incomeDescription: income.description,
      category: expense.category,
    });
  }

  const candidateExpenses = transactions.filter(
    (t) => t.type === "expense" && t.accountId && !spokenFor.has(t.id),
  );
  const candidateIncomes = transactions.filter(
    (t) => t.type === "income" && t.accountId && !spokenFor.has(t.id),
  );

  // Incomes by amount in cents: a pair moves the exact same amount, so each
  // expense only looks at its own bucket instead of every income (O(n) rather
  // than O(n^2) on a year of rows).
  const incomesByCents = new Map<number, Transaction[]>();
  for (const income of candidateIncomes) {
    const key = Math.round(income.amount * 100);
    const bucket = incomesByCents.get(key);
    if (bucket) bucket.push(income);
    else incomesByCents.set(key, [income]);
  }
  const ibanOf = new Map(
    accounts.filter((a) => a.iban).map((a) => [a.id, normalizeIban(a.iban!)] as const),
  );

  const claimed = new Set<Id>();

  for (const expense of candidateExpenses) {
    let best: { income: Transaction; score: number } | null = null;

    for (const income of incomesByCents.get(Math.round(expense.amount * 100)) ?? []) {
      if (claimed.has(income.id)) continue;
      // A transfer moves between two different accounts.
      if (expense.accountId === income.accountId) continue;

      const dayGap = dateDifference(expense.date, income.date);
      if (dayGap > MAX_DAY_GAP) continue;

      // The receiving account's own IBAN in the booking text is proof enough.
      const toIban = income.accountId ? ibanOf.get(income.accountId) : undefined;
      const score =
        toIban && normalizeIban(expense.description).includes(toIban)
          ? 100
          : computeConfidence(
              dayGap === 0,
              dayGap,
              descriptionSimilarity(expense.description, income.description),
            );
      if (score >= MIN_CONFIDENCE && (!best || score > best.score)) {
        best = { income, score };
      }
    }

    if (!best) continue;
    claimed.add(best.income.id);
    pairs.push({
      linkId: null,
      expenseId: expense.id,
      incomeId: best.income.id,
      amount: best.income.amount,
      fromAccountId: expense.accountId,
      toAccountId: best.income.accountId,
      fromAccountName: expense.accountId ? (accountName.get(expense.accountId) ?? null) : null,
      toAccountName: best.income.accountId
        ? (accountName.get(best.income.accountId) ?? null)
        : null,
      confidence: best.score,
      matchedBy: "auto",
      expenseDate: expense.date,
      incomeDate: best.income.date,
      expenseDescription: expense.description,
      incomeDescription: best.income.description,
      category: expense.category,
    });
  }

  const hiddenIds = new Set<Id>();
  for (const p of pairs) {
    hiddenIds.add(p.expenseId);
    hiddenIds.add(p.incomeId);
  }

  return { pairs, hiddenIds };
}
