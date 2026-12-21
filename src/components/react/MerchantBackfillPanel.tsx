import { useEffect, useRef, useState } from "react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import type { MerchantBackfillResult, MerchantBackfillStatus } from "@/shared/types";

/** Sums over every batch of one run; coverage comes from the latest batch. */
interface RunTotals {
  processed: number;
  updated: number;
  failed: number;
  newMerchants: number;
  logosFetched: number;
  aiLookups: number;
  last: MerchantBackfillResult;
}

function addBatch(prev: RunTotals | null, r: MerchantBackfillResult): RunTotals {
  return {
    processed: (prev?.processed ?? 0) + r.processed,
    updated: (prev?.updated ?? 0) + r.updated,
    failed: (prev?.failed ?? 0) + r.failed,
    newMerchants: (prev?.newMerchants ?? 0) + r.newMerchants,
    logosFetched: (prev?.logosFetched ?? 0) + r.logosFetched,
    aiLookups: (prev?.aiLookups ?? 0) + r.aiLookups,
    last: r,
  };
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** Admin: link merchants and logos to bookings imported before merchant detection. */
export default function MerchantBackfillPanel() {
  const {
    data: status,
    refetch,
    setData,
  } = useApi<MerchantBackfillStatus>("/api/admin/backfill-merchants");
  const [isRunning, setIsRunning] = useState(false);
  const [totals, setTotals] = useState<RunTotals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isMounted = useRef(true);
  useEffect(() => () => void (isMounted.current = false), []);

  const run = async () => {
    setIsRunning(true);
    setError(null);
    setTotals(null);
    try {
      // Batches until the server says it is done or a batch makes no progress.
      for (;;) {
        const r = await api.post<MerchantBackfillResult>("/api/admin/backfill-merchants");
        if (!isMounted.current) return;
        setTotals((prev) => addBatch(prev, r));
        setData((prev) => ({
          total: prev?.total ?? 0,
          remaining: r.remaining,
          done: (prev?.total ?? 0) - r.remaining,
        }));
        if (r.isComplete || r.processed === 0) break;
      }
      emit("transactions-changed");
    } catch (err) {
      setError(errorMessage(err, t("The backfill stopped.")));
    } finally {
      if (isMounted.current) setIsRunning(false);
      void refetch();
    }
  };

  const total = status?.total ?? 0;
  const done = status?.done ?? 0;
  const percent = total === 0 ? 100 : Math.round((done / total) * 100);

  return (
    <SectionCard
      title={t("Merchant backfill")}
      description={t(
        "Match merchants and logos for older bookings that were imported before merchant detection.",
      )}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <Progress
            value={percent}
            aria-label={t("Bookings with a merchant")}
            className="h-2 flex-1 bg-muted"
          />
          <p className="text-sm tabular-nums">
            {status ? t("{done} of {total}", { done, total }) : "…"}
            <span className="sr-only"> {t("bookings have a merchant")}</span>
          </p>
          <Button variant="outline" onClick={run} disabled={isRunning || !status}>
            {isRunning ? t("Running…") : status?.remaining ? t("Run backfill") : t("Run again")}
          </Button>
        </div>
        {status && status.remaining === 0 && !totals && (
          <p className="text-sm text-muted-foreground">{t("Every booking has its merchant.")}</p>
        )}
        {totals && (
          <div aria-live="polite" className="rounded-lg bg-muted px-4 py-3 text-sm">
            <p className="mb-3 font-medium">
              {isRunning ? t("Running…") : t("Last run")}
              {": "}
              {t("{processed} bookings checked, {updated} linked to a merchant.", {
                processed: totals.processed,
                updated: totals.updated,
              })}
            </p>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label={t("Merchants")} value={totals.last.merchants} />
              <Stat label={t("Bookings with a brand")} value={totals.last.rowsWithBrand} />
              <Stat label={t("Bookings with a logo")} value={totals.last.rowsWithLogo} />
              <Stat label={t("Asked the AI")} value={totals.aiLookups} />
              <Stat label={t("New merchants")} value={totals.newMerchants} />
              <Stat label={t("Logos fetched")} value={totals.logosFetched} />
              <Stat label={t("Failed")} value={totals.failed} />
            </dl>
            {totals.last.errors.length > 0 && (
              <ul className="mt-3 max-h-32 overflow-y-auto font-mono text-xs text-muted-foreground">
                {totals.last.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </div>
    </SectionCard>
  );
}
