import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "./database.types";
import type {
  IgnoredTransaction,
  MatchResult,
  ParsedTransaction,
  StatementProcessingResult,
} from "./parsers/types";

// Levenshtein distance for string similarity
function levenshteinDistance(str1: string, str2: string): number {
  const m = str1.length;
  const n = str2.length;
  const dp: number[][] = Array(m + 1)
    .fill(null)
    .map(() => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (str1[i - 1] === str2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1, // deletion
          dp[i][j - 1] + 1, // insertion
          dp[i - 1][j - 1] + 1, // substitution
        );
      }
    }
  }

  return dp[m][n];
}

function normalizeDescription(description: string): string {
  return description
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ") // remove special chars
    .replace(/\s+/g, " ") // normalize whitespace
    .replace(/\b(pos|check|card|purchase|payment)\b/g, "") // remove common prefixes
    .trim();
}

function calculateDescriptionSimilarity(desc1: string, desc2: string): number {
  const normalized1 = normalizeDescription(desc1);
  const normalized2 = normalizeDescription(desc2);

  if (normalized1 === normalized2) return 1.0;

  const maxLength = Math.max(normalized1.length, normalized2.length);
  if (maxLength === 0) return 0.0;

  const distance = levenshteinDistance(normalized1, normalized2);
  return 1 - distance / maxLength;
}

function calculateDateSimilarity(csvDate: string, transactionDate: string): number {
  const csv = new Date(csvDate);
  const transaction = new Date(transactionDate);
  const diffDays = Math.abs((csv.getTime() - transaction.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 1.0;
  if (diffDays <= 1) return 0.9;
  if (diffDays <= 3) return 0.7;
  if (diffDays <= 7) return 0.5;
  return 0.0;
}

function calculateAmountSimilarity(csvAmount: number, transactionAmount: number): number {
  const csvAbs = Math.abs(csvAmount);
  const transactionAbs = Math.abs(transactionAmount);

  if (csvAbs === transactionAbs) return 1.0;

  const diff = Math.abs(csvAbs - transactionAbs);
  const avg = (csvAbs + transactionAbs) / 2;

  // Within 1%: excellent match
  if (diff / avg <= 0.01) return 1.0;
  // Within 5%: good match
  if (diff / avg <= 0.05) return 0.9;
  // Within 10%: acceptable match
  if (diff / avg <= 0.1) return 0.7;
  // Within 20%: poor match
  if (diff / avg <= 0.2) return 0.5;

  return 0.0;
}

function calculateMatchConfidence(
  csvTransaction: ParsedTransaction,
  existingAmount: number,
  existingDate: string,
  existingDescription: string,
): number {
  const descriptionScore = calculateDescriptionSimilarity(
    csvTransaction.description,
    existingDescription,
  );
  const dateScore = calculateDateSimilarity(csvTransaction.date, existingDate);
  const amountScore = calculateAmountSimilarity(csvTransaction.amount, existingAmount);

  // Weight the scores
  // Exact amount match is strong signal (40%)
  // Date proximity matters (30%)
  // Description similarity (30%)
  const confidence = amountScore * 0.4 + dateScore * 0.3 + descriptionScore * 0.3;

  return Math.round(confidence * 100);
}

// Category suggestion based on keywords
const EXPENSE_CATEGORY_KEYWORDS: Record<string, string[]> = {
  food: [
    "restaurant",
    "food",
    "grocery",
    "cafe",
    "coffee",
    "starbucks",
    "mcdonalds",
    "doordash",
    "ubereats",
    "grubhub",
  ],
  transport: [
    "uber",
    "lyft",
    "taxi",
    "gas",
    "fuel",
    "transit",
    "parking",
    "toll",
    "mta",
    "train",
    "bus",
  ],
  shopping: [
    "amazon",
    "walmart",
    "target",
    "costco",
    "best buy",
    "apple",
    "nike",
    "adidas",
    "purchase",
  ],
  bills: [
    "electric",
    "gas bill",
    "water",
    "internet",
    "phone",
    "insurance",
    "rent",
    "mortgage",
    "utility",
  ],
  entertainment: ["netflix", "spotify", "hulu", "disney", "movie", "theater", "concert", "game"],
  health: ["pharmacy", "doctor", "hospital", "medical", "gym", "fitness", "health"],
};

const INCOME_CATEGORY_KEYWORDS: Record<string, string[]> = {
  salary: ["salary", "payroll", "wage", "direct deposit"],
  freelance: ["freelance", "consulting", "contract", "payment received"],
  investment: ["dividend", "interest", "investment"],
  refund: ["refund", "rebate", "cashback"],
  gift: ["gift", "transfer received"],
};

export function suggestCategory(description: string, isIncome: boolean): string | undefined {
  const normalized = description.toLowerCase();
  const keywords = isIncome ? INCOME_CATEGORY_KEYWORDS : EXPENSE_CATEGORY_KEYWORDS;

  for (const [category, words] of Object.entries(keywords)) {
    for (const word of words) {
      if (normalized.includes(word)) {
        return category;
      }
    }
  }

  return undefined;
}

interface ExpenseRow {
  id: number;
  description: string;
  amount: number;
  expense_date: string;
  category: string;
}

interface IncomeRow {
  id: number;
  description: string;
  amount: number;
  income_date: string;
  category: string;
}

export async function matchTransactions(
  supabase: SupabaseClient<Database>,
  userId: string,
  transactions: ParsedTransaction[],
  accountId?: number,
): Promise<StatementProcessingResult> {
  // Get date range from transactions
  const dates = transactions.map((t) => t.date).sort();
  if (dates.length === 0) {
    return {
      totalTransactions: 0,
      matched: [],
      newExpenses: [],
      newIncomes: [],
      ignored: [],
      errors: [],
    };
  }

  const startDate = dates[0];
  const endDate = dates[dates.length - 1];

  // Extend range by 7 days on each side for matching
  const extendedStart = new Date(startDate);
  extendedStart.setDate(extendedStart.getDate() - 7);
  const extendedEnd = new Date(endDate);
  extendedEnd.setDate(extendedEnd.getDate() + 7);

  // Fetch existing expenses and incomes in date range
  let expensesQuery = supabase
    .from("expenses")
    .select("id, description, amount, expense_date, category")
    .eq("user_id", userId)
    .gte("expense_date", extendedStart.toISOString().split("T")[0])
    .lte("expense_date", extendedEnd.toISOString().split("T")[0]);

  if (accountId !== undefined) {
    expensesQuery = expensesQuery.eq("account_id", accountId);
  }

  let incomesQuery = supabase
    .from("incomes")
    .select("id, description, amount, income_date, category")
    .eq("user_id", userId)
    .gte("income_date", extendedStart.toISOString().split("T")[0])
    .lte("income_date", extendedEnd.toISOString().split("T")[0]);

  if (accountId !== undefined) {
    incomesQuery = incomesQuery.eq("account_id", accountId);
  }

  const [expensesResult, incomesResult] = await Promise.all([expensesQuery, incomesQuery]);

  if (expensesResult.error) {
    throw new Error(`Failed to fetch expenses: ${expensesResult.error.message}`);
  }
  if (incomesResult.error) {
    throw new Error(`Failed to fetch incomes: ${incomesResult.error.message}`);
  }

  const expenses = (expensesResult.data || []) as ExpenseRow[];
  const incomes = (incomesResult.data || []) as IncomeRow[];

  const matched: MatchResult[] = [];
  const newExpenses: ParsedTransaction[] = [];
  const newIncomes: ParsedTransaction[] = [];
  const ignored: IgnoredTransaction[] = [];

  for (const transaction of transactions) {
    const isIncome = transaction.amount > 0;

    if (isIncome) {
      // Match against existing incomes
      let bestMatch: { income: IncomeRow; confidence: number } | null = null;

      for (const income of incomes) {
        const confidence = calculateMatchConfidence(
          transaction,
          income.amount,
          income.income_date,
          income.description,
        );

        if (confidence >= 50 && (!bestMatch || confidence > bestMatch.confidence)) {
          bestMatch = { income, confidence };
        }
      }

      if (bestMatch && bestMatch.confidence >= 70) {
        matched.push({
          csvTransaction: transaction,
          matchedIncome: {
            id: bestMatch.income.id,
            description: bestMatch.income.description,
            amount: bestMatch.income.amount,
            income_date: bestMatch.income.income_date,
            category: bestMatch.income.category,
          },
          confidence: bestMatch.confidence,
          type: "income",
        });
      } else {
        newIncomes.push(transaction);
      }
    } else {
      // Match against existing expenses
      let bestMatch: { expense: ExpenseRow; confidence: number } | null = null;

      for (const expense of expenses) {
        const confidence = calculateMatchConfidence(
          transaction,
          expense.amount,
          expense.expense_date,
          expense.description,
        );

        if (confidence >= 50 && (!bestMatch || confidence > bestMatch.confidence)) {
          bestMatch = { expense, confidence };
        }
      }

      if (bestMatch && bestMatch.confidence >= 70) {
        matched.push({
          csvTransaction: transaction,
          matchedExpense: {
            id: bestMatch.expense.id,
            description: bestMatch.expense.description,
            amount: bestMatch.expense.amount,
            expense_date: bestMatch.expense.expense_date,
            category: bestMatch.expense.category,
          },
          confidence: bestMatch.confidence,
          type: "expense",
        });
      } else {
        newExpenses.push(transaction);
      }
    }
  }

  return {
    totalTransactions: transactions.length,
    matched,
    newExpenses,
    newIncomes,
    ignored,
    errors: [],
  };
}
