import { api } from "@/lib/api-client";
import type { ColumnMapping } from "@/lib/parsers/types";
import type { ImportResult } from "@/shared/types";

import type { ImportOutcome, ReviewRow, UploadResponse } from "./model";

/** Parses a statement on the server; nothing is written yet. */
export function uploadStatement(
  file: File,
  accountId: string,
  mapping?: ColumnMapping,
): Promise<UploadResponse> {
  const form = new FormData();
  form.append("file", file);
  if (mapping) form.append("columnMapping", JSON.stringify(mapping));
  if (accountId) form.append("accountId", accountId);
  return api.upload<UploadResponse>("/api/statements/upload", form);
}

/**
 * Writes the selected rows: matched ones merge into their booking (taking the
 * bank's date, amount and text), the rest are added to the account.
 */
export async function saveImport(
  rows: readonly ReviewRow[],
  accountId: string,
): Promise<ImportOutcome> {
  const merges = rows.filter((r) => r.matched);
  const fresh = rows.filter((r) => !r.matched);
  const outcome: ImportOutcome = { created: 0, merged: 0, skipped: 0 };

  if (merges.length) {
    const { updated } = await api.post<{ updated: number }>("/api/statements/accept-matches", {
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
    const result = await api.post<ImportResult>("/api/statements/add-new", {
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
