/**
 * What follows a hand-picked category, on the web and in the app: the offer
 * to file the same merchant's other unconfirmed bookings too, confirming the
 * AI's guesses, and filing a whole group of open bookings at once.
 */
import type { ApiClient } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import { t, tn } from "@/lib/i18n";
import type {
  AiAccuracyStats,
  ApplySimilarResponse,
  CategorizeAllResponse,
  CorrectionResult,
  Id,
  OpenGroup,
} from "@/shared/types";

/** The offer after a change, or null when no other booking would follow. */
export async function similarOffer(client: ApiClient, transactionId: Id) {
  const preview = await client.post<ApplySimilarResponse>("/api/ai/apply-similar", {
    transactionId,
    dryRun: true,
  });
  if (preview.count === 0) return null;
  const label = getCategoryLabel(preview.category);
  return {
    title: tn("{count} similar booking found", "{count} similar bookings found", preview.count),
    description: t("Same merchant, not yet confirmed. File them under {label} too?", { label }),
    actionLabel: t("Apply to {count} similar", { count: preview.count }),
    /** Files them and says how many followed. */
    apply: async () => {
      const done = await client.post<ApplySimilarResponse>("/api/ai/apply-similar", {
        transactionId,
        dryRun: false,
      });
      return t("{count} more filed under {label}", { count: done.count, label });
    },
  };
}

/** Confirms the categories the AI suggested; answers with what to tell the user. */
export async function acceptCategories(client: ApiClient, transactionIds: Id[]): Promise<string> {
  const result = await client.post<CorrectionResult>("/api/ai/accept", { transactionIds });
  const count = result.confirmed.length;
  return count === 1 ? t("Category confirmed") : t("{count} categories confirmed", { count });
}

export const openGroups = (client: ApiClient) => client.get<OpenGroup[]>("/api/ai/open-groups");

/** The bulk route takes at most this many ids per call. */
export const bulkLimit = 500;

/** Files every booking of an open group under one category, which also teaches a rule. */
export async function fileGroup(client: ApiClient, group: OpenGroup, category: string) {
  for (let i = 0; i < group.ids.length; i += bulkLimit) {
    await client.post("/api/transactions/bulk", {
      action: "setCategory",
      ids: group.ids.slice(i, i + bulkLimit),
      value: category,
    });
  }
  return tn(
    "{count} booking filed under {category}",
    "{count} bookings filed under {category}",
    group.count,
    { category: getCategoryLabel(category) },
  );
}

export const groupLine = (group: OpenGroup) =>
  tn("{count} booking", "{count} bookings", group.count);

export const aiStats = (client: ApiClient, trackerId: string, days = 30) =>
  client.get<AiAccuracyStats>(`/api/tracker-settings/${trackerId}/ai-stats`, { days });

/** "84% kept over the last 30 days, …", or null before the AI decided anything. */
export function accuracyLine(stats: AiAccuracyStats | undefined): string | null {
  const s = stats?.summary;
  if (!s || s.total === 0) return null;
  return t(
    "{percent}% kept over the last 30 days, {total} bookings categorized. {corrected} changed by you, the model learns from those.",
    { percent: Math.round(s.accuracy), total: s.total, corrected: s.corrected },
  );
}

/** The result line of "Re-categorize all". */
export function describeCategorizeAll(r: CategorizeAllResponse): string {
  const parts = [
    t("{updated} of {processed} bookings changed", { updated: r.updated, processed: r.processed }),
  ];
  if (r.needsReview) parts.push(t("{needsReview} need a check", { needsReview: r.needsReview }));
  if (r.skipped)
    parts.push(t("{skipped} skipped (set by you, or transfers)", { skipped: r.skipped }));
  const ai =
    r.aiStatus === "disabled"
      ? t("AI categorization is off, so only rules and keywords decided.")
      : r.aiStatus === "not_configured"
        ? t("No AI provider is set up, so only rules and keywords decided.")
        : r.aiStatus === "failed"
          ? t("The AI was unreachable, so rules and keywords decided.")
          : r.aiStatus === "partial"
            ? t("The AI answered only some rows; keywords decided the rest.")
            : "";
  return `${parts.join(", ")}. ${ai}`.trim();
}
