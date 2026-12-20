import { api } from "@/lib/api-client";
import type { ColumnMapping } from "@/lib/parsers/types";
import type { UploadResponse } from "@/lib/statementImport";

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
