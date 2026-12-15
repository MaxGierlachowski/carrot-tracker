import type { MerchantPreview, ParsedTransaction, ParseError } from "@/lib/parsers/types";
import type {
  AiStatus,
  CategorySource,
  CategoryStatus,
  Transaction,
  TransactionType,
} from "@/shared/types";

/** One statement row as `POST /api/statements/upload` answers it. */
export interface StatementRow {
  csvTransaction: ParsedTransaction;
  type: TransactionType;
  /** The existing transaction this row appears to be. */
  matched: Transaction | null;
  /** 0-100. */
  confidence: number;
  suggestedCategory?: string;
  categorySource?: CategorySource;
  categoryStatus?: CategoryStatus;
  aiConfidence?: number;
  aiReason?: string;
  merchant?: MerchantPreview;
}

export interface UploadResponse {
  totalTransactions: number;
  matched: StatementRow[];
  unmatched: StatementRow[];
  errors: ParseError[];
  aiEnabled?: boolean;
  aiStatus?: AiStatus;
  /** The file parsed to nothing: the columns have to be picked by hand. */
  requiresMapping?: boolean;
  headers?: string[];
  sampleRows?: Record<string, string>[];
}

/**
 * What importing a row does: add it, merge it into an existing booking, merge
 * it into a series' expected payment, or nothing (already imported).
 */
export type RowResult = "new" | "match" | "series" | "duplicate";

export interface ReviewRow {
  key: string;
  result: RowResult;
  type: TransactionType;
  date: string;
  description: string;
  remittance?: string;
  /** Positive magnitude. */
  amount: number;
  category: string;
  categorySource: CategorySource | null;
  categoryStatus?: CategoryStatus;
  aiConfidence?: number;
  matched: Transaction | null;
  /** Match score, 0-100. */
  confidence: number;
}

/** A matched row that was already confirmed by a booking with the same facts. */
function isAlreadyImported(row: StatementRow, amount: number): boolean {
  const m = row.matched;
  return Boolean(
    m?.reconciled && m.date === row.csvTransaction.date && Math.abs(m.amount - amount) < 0.005,
  );
}

function resultOf(row: StatementRow, amount: number): RowResult {
  if (!row.matched) return "new";
  if (isAlreadyImported(row, amount)) return "duplicate";
  return row.matched.recurringId ? "series" : "match";
}

/** Flattens the upload response into review rows, newest first. */
export function toReviewRows(response: UploadResponse): ReviewRow[] {
  const rows = [...response.matched, ...response.unmatched].map((row, index): ReviewRow => {
    const amount = Math.abs(row.csvTransaction.amount);
    return {
      key: `${index}-${row.csvTransaction.date}-${row.csvTransaction.description}`,
      result: resultOf(row, amount),
      type: row.type,
      date: row.csvTransaction.date,
      description: row.csvTransaction.description,
      remittance: row.csvTransaction.remittance,
      amount,
      // A merged row keeps the category it already has.
      category: row.matched?.category ?? row.suggestedCategory ?? "other",
      categorySource: row.matched?.categorySource ?? row.categorySource ?? null,
      categoryStatus: row.matched ? undefined : row.categoryStatus,
      aiConfidence: row.matched ? undefined : row.aiConfidence,
      matched: row.matched,
      confidence: row.confidence,
    };
  });
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

/** Rows ticked by default: everything that would change something. */
export function defaultSelection(rows: readonly ReviewRow[]): Set<string> {
  return new Set(rows.filter((r) => r.result !== "duplicate").map((r) => r.key));
}

export function countByResult(rows: readonly ReviewRow[]): Record<RowResult, number> {
  const counts: Record<RowResult, number> = { new: 0, match: 0, series: 0, duplicate: 0 };
  for (const row of rows) counts[row.result] += 1;
  return counts;
}

/** What the import did, for the done step. */
export interface ImportOutcome {
  created: number;
  merged: number;
  /** Already in the account, so not added again. */
  skipped: number;
}
