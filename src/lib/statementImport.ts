import type { ApiClient } from "@/lib/api-client";
import { type Message, msg } from "@/lib/i18n";
import type {
  ColumnMapping,
  MerchantPreview,
  ParsedTransaction,
  ParseError,
} from "@/lib/parsers/types";
import type {
  AiStatus,
  CategorySource,
  CategoryStatus,
  ImportResult,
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
  /** The server's best guess at the columns, to start the mapping from. */
  detectedMapping?: ColumnMapping;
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

export type ColumnKey = keyof ColumnMapping;

/** The columns a statement needs, for picking them by hand when detection fails. */
export const mappingFields: { key: ColumnKey; label: Message; hint?: Message }[] = [
  { key: "dateColumn", label: msg("Date (required)") },
  { key: "descriptionColumn", label: msg("Description (required)") },
  {
    key: "amountColumn",
    label: msg("Amount"),
    hint: msg("One signed column. Or use debit and credit."),
  },
  { key: "debitColumn", label: msg("Debit (money out)") },
  { key: "creditColumn", label: msg("Credit (money in)") },
  {
    key: "counterpartyColumn",
    label: msg("Payee or payer"),
    hint: msg("Preferred over the description."),
  },
  {
    key: "indicatorColumn",
    label: msg("Debit/credit marker"),
    hint: msg("S/H column for unsigned amounts."),
  },
];

export function isMappingComplete(m: Partial<ColumnMapping>): m is ColumnMapping {
  return Boolean(
    m.dateColumn && m.descriptionColumn && (m.amountColumn || m.debitColumn || m.creditColumn),
  );
}

/**
 * Writes the selected rows: matched ones merge into their booking (taking the
 * bank's date, amount and text), the rest are added to the account.
 */
export async function saveImport(
  client: ApiClient,
  rows: readonly ReviewRow[],
  accountId: string,
): Promise<ImportOutcome> {
  const merges = rows.filter((r) => r.matched);
  const fresh = rows.filter((r) => !r.matched);
  const outcome: ImportOutcome = { created: 0, merged: 0, skipped: 0 };

  if (merges.length) {
    const { updated } = await client.post<{ updated: number }>("/api/statements/accept-matches", {
      matches: merges.map((r) => ({
        transactionId: r.matched!.id,
        description: r.description,
        amount: r.amount,
        date: r.date,
      })),
    });
    outcome.merged = updated;
  }

  if (fresh.length) {
    const result = await client.post<ImportResult>("/api/statements/add-new", {
      accountId: accountId || null,
      transactions: fresh.map((r) => ({
        type: r.type,
        date: r.date,
        description: r.description,
        amount: r.amount,
        category: r.category,
        ...(r.remittance ? { remittance: r.remittance.slice(0, 500) } : {}),
      })),
    });
    outcome.created = result.created;
    outcome.skipped = result.skipped + result.skippedDuplicates;
  }
  return outcome;
}
