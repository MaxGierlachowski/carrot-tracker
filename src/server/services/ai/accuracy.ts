/**
 * AI accuracy: the share of the model's predictions the user did not correct.
 *
 * Only `ai` decisions count. Rules, history, brands, keywords and fallbacks
 * are logged too, but counting them would credit the AI with the user's own
 * choices and with guesses it never made.
 */
import type { LogEntry } from "@/server/repositories/categorizationLog";
import type { AiAccuracyPoint, AiAccuracyStats, DecisionSource } from "@/shared/types";

/** Entries written before the source was logged: the old code also logged
 *  keyword fallbacks and user-set rows, recognisable by their reason. */
function isAiEntry(e: LogEntry): boolean {
  if (e.source) return e.source === "ai";
  const reason = e.reason ?? "";
  return !/fallback|User-set|not found/i.test(reason);
}

const isCorrect = (e: LogEntry) => !e.correctedCategory || e.correctedCategory === e.category;
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
const avg = (sum: number, n: number) => (n ? Math.round((sum / n) * 100) / 100 : 0);

export function accuracyStats(entries: readonly LogEntry[]): AiAccuracyStats {
  const bySource: Partial<Record<DecisionSource, number>> = {};
  for (const e of entries) {
    const source = e.source ?? (isAiEntry(e) ? "ai" : "keyword");
    bySource[source] = (bySource[source] ?? 0) + 1;
  }

  const ai = entries.filter(isAiEntry);
  const byDay = new Map<string, { total: number; correct: number; confidence: number }>();
  for (const e of ai) {
    const day = e.created.slice(0, 10);
    const bucket = byDay.get(day) ?? { total: 0, correct: 0, confidence: 0 };
    bucket.total += 1;
    if (isCorrect(e)) bucket.correct += 1;
    bucket.confidence += e.confidence ?? 0;
    byDay.set(day, bucket);
  }

  const series: AiAccuracyPoint[] = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      total: v.total,
      correct: v.correct,
      accuracy: pct(v.correct, v.total),
      averageConfidence: avg(v.confidence, v.total),
    }));

  const correct = ai.filter(isCorrect).length;
  const confidence = ai.reduce((sum, e) => sum + (e.confidence ?? 0), 0);
  return {
    series,
    summary: {
      total: ai.length,
      correct,
      corrected: ai.length - correct,
      accuracy: pct(correct, ai.length),
      averageConfidence: avg(confidence, ai.length),
    },
    bySource,
  };
}
