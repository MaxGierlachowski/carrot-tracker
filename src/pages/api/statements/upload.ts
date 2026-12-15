import { canParseCSV, parseCSV } from "@/lib/parsers/csvParser";
import { requireTracker } from "@/server/auth";
import { getAdminPb } from "@/server/db/pb";
import { badRequest, found, handle, json, parse } from "@/server/http";
import * as accountsRepo from "@/server/repositories/accounts";
import * as trackerSettings from "@/server/repositories/trackerSettings";
import { categorizeRawTransactions } from "@/server/services/ai/categorize";
import { matchStatement } from "@/server/services/matching";
import { resolveMerchant } from "@/server/services/merchants/resolution";
import { statementUploadFields } from "@/shared/schemas";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Parses an uploaded statement and previews what importing it would do.
 *
 * Nothing is written here: the response drives a review screen, and the user
 * confirms through /api/statements/accept-matches or /add-new.
 */
export const POST = handle(async ({ request, locals, cookies }) => {
  const { trackerId } = await requireTracker(locals, cookies);

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) throw badRequest("No file provided");
  if (file.size > MAX_FILE_BYTES) throw badRequest("File size exceeds the 5MB limit");
  if (!canParseCSV(file)) throw badRequest("Invalid file type. Please upload a CSV file.");

  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" && value !== "" ? value : undefined;
  };
  const { dateFormat, columnMapping, accountId } = parse(statementUploadFields, {
    dateFormat: field("dateFormat"),
    columnMapping: field("columnMapping"),
    accountId: field("accountId"),
  });
  if (accountId) {
    found(await accountsRepo.getInTracker(locals.pb, trackerId, accountId), "Account not found");
  }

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
