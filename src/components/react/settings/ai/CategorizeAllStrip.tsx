import { BarChart3 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { AiAccuracyStats, CategorizeAllResponse } from "@/shared/types";

interface CategorizeAllStripProps {
  trackerId: string;
  isAiEnabled: boolean;
}

function describe(r: CategorizeAllResponse): string {
  const parts = [`${r.updated} of ${r.processed} bookings changed`];
  if (r.needsReview) parts.push(`${r.needsReview} need a check`);
  if (r.skipped) parts.push(`${r.skipped} skipped (set by you, or transfers)`);
  const ai =
    r.aiStatus === "disabled"
      ? " AI categorization is off, so only rules and keywords decided."
      : r.aiStatus === "not_configured"
        ? " No AI provider is set up, so only rules and keywords decided."
        : r.aiStatus === "failed"
          ? " The AI was unreachable, so rules and keywords decided."
          : r.aiStatus === "partial"
            ? " The AI answered only some rows; keywords decided the rest."
            : "";
  return `${parts.join(", ")}.${ai}`;
}

/** The 30-day "% kept" summary and the re-categorize-all action. */
export function CategorizeAllStrip({ trackerId, isAiEnabled }: CategorizeAllStripProps) {
  const { data: stats, refetch } = useApi<AiAccuracyStats>(
    `/api/tracker-settings/${trackerId}/ai-stats`,
    { params: { days: 30 } },
  );
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [isConfirmingFresh, setIsConfirmingFresh] = useState(false);

  const run = async (fresh: boolean) => {
    setIsConfirmingFresh(false);
    setIsRunning(true);
    setResult(null);
    try {
      const response = await api.post<CategorizeAllResponse>("/api/ai/categorize-all", { fresh });
      setResult({ ok: response.aiStatus !== "failed", text: describe(response) });
      emit("transactions-changed");
      void refetch();
    } catch (err) {
      setResult({ ok: false, text: errorMessage(err, "Re-categorizing failed.") });
    } finally {
      setIsRunning(false);
    }
  };

  const s = stats?.summary;
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-ai-soft px-3.5 py-3 text-sm sm:flex-row sm:items-center">
      <BarChart3 aria-hidden="true" className="size-[18px] shrink-0 text-ai max-sm:hidden" />
      <div className="flex-1" aria-live="polite">
        {s && s.total > 0 ? (
          <p>
            <span className="font-semibold">{Math.round(s.accuracy)}% kept</span> over the last 30
            days, {s.total} bookings categorized. {s.corrected} changed by you, the model learns
            from those.
          </p>
        ) : (
          <p>No AI categorizations in the last 30 days yet.</p>
        )}
        {!isAiEnabled && (
          <p id="categorize-all-hint" className="mt-1 text-muted-foreground">
            Turn on AI categorization above to re-categorize with the AI.
          </p>
        )}
        {isRunning && <p className="mt-1 text-muted-foreground">Re-categorizing all bookings…</p>}
        {result && (
          <p
            role={result.ok ? undefined : "alert"}
            className={result.ok ? "mt-1" : "mt-1 font-medium text-destructive"}
          >
            {result.text}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => run(false)}
          disabled={isRunning || !isAiEnabled}
          aria-describedby={isAiEnabled ? undefined : "categorize-all-hint"}
        >
          {isRunning ? "Working…" : "Re-categorize all"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsConfirmingFresh(true)}
          disabled={isRunning || !isAiEnabled}
          aria-describedby={isAiEnabled ? undefined : "categorize-all-hint"}
        >
          Start fresh
        </Button>
      </div>
      <ConfirmDialog
        open={isConfirmingFresh}
        onOpenChange={setIsConfirmingFresh}
        title="Re-categorize everything from scratch?"
        description="The AI decides every booking again, including the categories you set yourself and those set by learned rules. Your learned rules stay saved and still apply to new bookings. Rows the AI is unsure about are marked for review."
        confirmLabel="Start fresh"
        destructive
        onConfirm={() => run(true)}
      />
    </div>
  );
}
