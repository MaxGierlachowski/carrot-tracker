import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export interface TransferPair {
  expenseId: number;
  incomeId: number;
  amount: number;
  fromAccountId: number;
  toAccountId: number;
  fromAccountName: string;
  toAccountName: string;
  expenseDate: string;
  incomeDate: string;
  expenseDescription: string;
  incomeDescription: string;
  confidence: number;
  category: string;
  linkId: number | null;
}

interface LeanTransaction {
  id: number;
  amount: number;
  date: string;
  description: string;
  account_id: number | null;
  category: string;
}

interface AccountInfo {
  id: number;
  name: string;
}

interface ExistingLink {
  id: number;
  expense_transaction_id: number;
  income_transaction_id: number;
  confidence: number;
  status: string;
}

function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i]![j] = dp[i - 1]![j - 1]!;
      } else {
        dp[i]![j] =
          Math.min(
            dp[i - 1]![j]! + 1,
            dp[i]![j - 1]! + 1,
            dp[i - 1]![j - 1]! + 1,
          )!;
      }
    }
  }

  return dp[m]![n]!;
}

function normalizeDescription(description: string): string {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function descriptionSimilarity(desc1: string, desc2: string): number {
  const n1 = normalizeDescription(desc1);
  const n2 = normalizeDescription(desc2);

  if (n1 === n2) return 1.0;

  const maxLen = Math.max(n1.length, n2.length);
  if (maxLen === 0) return 1.0;

  const distance = levenshteinDistance(n1, n2);
  return 1 - distance / maxLen;
}

function dateDifference(date1: string, date2: string): number {
  const d1 = new Date(date1 + "T00:00:00");
  const d2 = new Date(date2 + "T00:00:00");
  return Math.abs((d1.getTime() - d2.getTime()) / (1000 * 60 * 60 * 24));
}

function computeConfidence(
  sameDay: boolean,
  dayDiff: number,
  similarity: number,
): number {
  let score = 50;

  if (sameDay) {
    score += 30;
  } else if (dayDiff === 1) {
    score += 25;
  } else if (dayDiff === 2) {
    score += 15;
  }

  score += Math.round(similarity * 20);

  return score;
}

export async function detectTransfers(
  supabase: SupabaseClient<Database>,
  trackerId: number,
  expenses: LeanTransaction[],
  incomes: LeanTransaction[],
  accounts: AccountInfo[],
): Promise<{
  transferPairs: TransferPair[];
  removedExpenseIds: Set<number>;
  removedIncomeIds: Set<number>;
}> {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  const { data: existingLinks } = await supabase
    .from("transfer_links")
    .select("id, expense_transaction_id, income_transaction_id, confidence, status")
    .eq("tracker_id", trackerId);

  const links = (existingLinks ?? []) as ExistingLink[];

  const linkedExpenseIds = new Set<number>();
  const linkedIncomeIds = new Set<number>();
  const existingPairs: TransferPair[] = [];

  for (const link of links) {
    linkedExpenseIds.add(link.expense_transaction_id);
    linkedIncomeIds.add(link.income_transaction_id);

    if (link.status === "active") {
      const expense = expenses.find((e) => e.id === link.expense_transaction_id);
      const income = incomes.find((i) => i.id === link.income_transaction_id);
      if (expense && income) {
        existingPairs.push({
          expenseId: expense.id,
          incomeId: income.id,
          amount: income.amount,
          fromAccountId: expense.account_id!,
          toAccountId: income.account_id!,
          fromAccountName: accountMap.get(expense.account_id!) ?? "Unknown",
          toAccountName: accountMap.get(income.account_id!) ?? "Unknown",
          expenseDate: expense.date,
          incomeDate: income.date,
          expenseDescription: expense.description,
          incomeDescription: income.description,
          confidence: link.confidence,
          category: expense.category,
          linkId: link.id,
        });
      }
    }
  }

  const availableExpenses = expenses.filter(
    (e) =>
      e.account_id != null &&
      !linkedExpenseIds.has(e.id) &&
      !linkedIncomeIds.has(e.id),
  );

  const availableIncomes = incomes.filter(
    (i) =>
      i.account_id != null &&
      !linkedIncomeIds.has(i.id) &&
      !linkedExpenseIds.has(i.id),
  );

  const newPairs: TransferPair[] = [];

  for (const expense of availableExpenses) {
    let bestScore = 0;
    let bestIncome: LeanTransaction | null = null;

    for (const income of availableIncomes) {
      if (expense.account_id === income.account_id) continue;

      if (Math.abs(expense.amount - income.amount) > 0.001) continue;

      const dayDiff = dateDifference(expense.date, income.date);
      if (dayDiff > 2) continue;

      const similarity = descriptionSimilarity(
        expense.description,
        income.description,
      );

      const score = computeConfidence(dayDiff === 0, dayDiff, similarity);

      if (score >= 80 && score > bestScore) {
        bestScore = score;
        bestIncome = income;
      }
    }

    if (bestIncome) {
      newPairs.push({
        expenseId: expense.id,
        incomeId: bestIncome.id,
        amount: bestIncome.amount,
        fromAccountId: expense.account_id!,
        toAccountId: bestIncome.account_id!,
        fromAccountName: accountMap.get(expense.account_id!) ?? "Unknown",
        toAccountName: accountMap.get(bestIncome.account_id!) ?? "Unknown",
        expenseDate: expense.date,
        incomeDate: bestIncome.date,
        expenseDescription: expense.description,
        incomeDescription: bestIncome.description,
        confidence: bestScore,
        category: expense.category,
        linkId: null,
      });

      const idx = availableIncomes.indexOf(bestIncome);
      if (idx >= 0) availableIncomes.splice(idx, 1);
    }
  }

  const allPairs = [...existingPairs, ...newPairs];

  const removedExpenseIds = new Set<number>();
  const removedIncomeIds = new Set<number>();

  for (const pair of allPairs) {
    removedExpenseIds.add(pair.expenseId);
    removedIncomeIds.add(pair.incomeId);
  }

  return {
    transferPairs: allPairs,
    removedExpenseIds,
    removedIncomeIds,
  };
}
