import type { Id } from "@/shared/types";

export interface MerchantPreview {
  name: string;
  confidence: "high" | "medium" | "low";
}

export interface ParsedTransaction {
  date: string; // ISO format (YYYY-MM-DD)
  description: string;
  amount: number; // negative = expense, positive = income/transfer
  currency?: string;
  rawText?: string; // original text for debugging
  remittance?: string; // the free text, when the description is the counterparty
  suggestedCategory?: string; // AI/category suggestion from matcher
  aiConfidence?: number | null; // confidence score 0-1 from AI categorization
  aiReason?: string | null; // explanation from AI categorization
  aiMerchantSuggestion?: string | null; // merchant name extracted by AI
  merchant?: MerchantPreview; // Resolved merchant preview for import review
}

export interface ColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  currencyColumn?: string;
  /** Who the money went to or came from; preferred over the free text. */
  counterpartyColumn?: string;
  /** S/H (Soll/Haben) markers giving the sign of an unsigned amount column. */
  indicatorColumn?: string;
}

export interface ParsedDocument {
  transactions: ParsedTransaction[];
  errors: ParseError[];
  detectedMapping?: ColumnMapping;
  rawHeaders?: string[];
  sampleRows?: Record<string, string>[];
  /** What the file turned out to be, for diagnostics. */
  delimiter?: string;
  encoding?: string;
}

export interface ParseError {
  row: number;
  column?: string;
  message: string;
  rawData?: string;
}

export interface DocumentParser {
  canParse(file: File): boolean;
  parse(file: File): Promise<ParsedDocument>;
}

export interface MatchResult {
  csvTransaction: ParsedTransaction;
  matchedExpense?: MatchedExpense;
  matchedIncome?: MatchedIncome;
  confidence: number;
  suggestedCategory?: string;
  type: "expense" | "income";
  merchant?: MerchantPreview; // Resolved merchant preview for import review
}

export interface MatchedExpense {
  id: Id;
  description: string;
  amount: number;
  expense_date: string;
  category: string;
}

export interface MatchedIncome {
  id: Id;
  description: string;
  amount: number;
  income_date: string;
  category: string;
}

export interface StatementProcessingResult {
  totalTransactions: number;
  matched: MatchResult[];
  newExpenses: ParsedTransaction[];
  newIncomes: ParsedTransaction[];
  ignored: IgnoredTransaction[];
  errors: ParseError[];
}

export interface IgnoredTransaction {
  transaction: ParsedTransaction;
  reason: "transfer" | "duplicate";
}

export interface AcceptMatchRequest {
  expenseMatches: {
    expenseId: Id;
    csvTransaction: ParsedTransaction;
    updateAmount?: boolean;
  }[];
  incomeMatches: {
    incomeId: Id;
    csvTransaction: ParsedTransaction;
    updateAmount?: boolean;
  }[];
}

export interface AddNewRequest {
  expenses: {
    date: string;
    description: string;
    amount: number;
    category?: string;
  }[];
  incomes: {
    date: string;
    description: string;
    amount: number;
    category?: string;
  }[];
}
