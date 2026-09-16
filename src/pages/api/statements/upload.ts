import { canParseCSV, parseCSV } from "@/lib/parsers/csvParser";
import type { ColumnMapping } from "@/lib/parsers/types";
import { getTrackerId, requireMembership, requireUser } from "@/server/auth";
import { isRecordId } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, handle, json } from "@/server/http";
import { trackerSettings } from "@/server/repositories/misc";
import { categorizeRawTransactions } from "@/server/services/ai/categorize";
import { matchStatement } from "@/server/services/matching";
import { resolveMerchant } from "@/server/services/merchants/resolution";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Parses an uploaded statement and previews what importing it would do.
 *
 * Nothing is written here: the response drives a review screen, and the user
 * confirms through /api/statements/accept-matches or /add-new.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const user = requireUser(locals);
  const trackerId = getTrackerId(cookies);
  await requireMembership(locals.pb, trackerId, user.id);

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) throw badRequest("No file provided");
  if (file.size > MAX_FILE_BYTES) throw badRequest("File size exceeds the 5MB limit");
  if (!canParseCSV(file)) throw badRequest("Invalid file type. Please upload a CSV file.");

  const dateFormat = (formData.get("dateFormat") as string) || undefined;
  const mappingJson = formData.get("columnMapping") as string | null;
  let columnMapping: ColumnMapping | undefined;
  if (mappingJson) {
    try {
      columnMapping = JSON.parse(mappingJson) as ColumnMapping;
    } catch {
      throw badRequest("columnMapping is not valid JSON");
    }
  }
  const accountParam = formData.get("accountId");
  const accountId =
    typeof accountParam === "string" && isRecordId(accountParam) ? accountParam : undefined;

  const parsed = await parseCSV(file, { dateFormat, columnMapping });

  // Nothing usable came out of the file but it does have a header row, so the
  // columns could not be worked out (or the mapping the user supplied was
  // wrong). Hand the headers and a few sample rows back and let the review
  // screen ask which column is which; there is nothing to match yet.
  if (parsed.transactions.length === 0 && parsed.rawHeaders?.length) {
    return json({
      data: {
        requiresMapping: true,
        headers: parsed.rawHeaders,
        sampleRows: parsed.sampleRows ?? [],
        detectedMapping: parsed.detectedMapping,
        totalTransactions: 0,
        matched: [],
        unmatched: [],
        errors: parsed.errors ?? [],
      },
    });
  }

  const result = await matchStatement(locals.pb, trackerId, parsed.transactions, accountId);

  // Resolve a merchant for each unmatched row so the review screen can show
  // who the counterparty is before anything is written.
  const withMerchants = result.unmatched.map((row) => ({
    ...row,
    merchant: resolveMerchant(row.csvTransaction.description),
  }));

  const adminPb = await getAdminPb();
  const settings = await trackerSettings.get(adminPb, trackerId);

  let aiSuggestions: Awaited<ReturnType<typeof categorizeRawTransactions>> = [];
  if (settings.aiEnabled && withMerchants.length) {
    try {
      aiSuggestions = await categorizeRawTransactions(
        locals.pb,
        adminPb,
        trackerId,
        withMerchants.map((r) => ({
          description: r.csvTransaction.description,
          amount: Math.abs(r.csvTransaction.amount),
          date: r.csvTransaction.date,
          type: r.type,
        })),
      );
    } catch (err) {
      // The preview is still useful without AI categories.
      console.error("[statements] AI categorization failed:", err);
    }
  }

  const suggestionByIndex = new Map(aiSuggestions.map((s) => [s.index, s]));
  const unmatched = withMerchants.map((row, index) => {
    const suggestion = suggestionByIndex.get(index);
    return suggestion
      ? {
          ...row,
          suggestedCategory: suggestion.category,
          aiConfidence: suggestion.confidence,
          aiReason: suggestion.reason,
        }
      : row;
  });

  return json({
    data: {
      totalTransactions: result.totalTransactions,
      matched: result.matched,
      unmatched,
      errors: parsed.errors ?? [],
      aiEnabled: settings.aiEnabled,
    },
  });
});
