import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { Button } from "@/components/ui/button";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { bucketRange, type Granularity } from "@/lib/statistics";

import type { ChartBucket } from "./ExpensesOverTime";

interface BucketDetailProps {
  bucket: ChartBucket;
  granularity: Granularity;
  accountId: string | null;
  hasPrevious: boolean;
  hasNext: boolean;
  onStep: (step: 1 | -1) => void;
}

function bucketTitle(bucket: ChartBucket, granularity: Granularity): string {
  const date = parseDateString(granularity === "months" ? `${bucket.key}-01` : bucket.key);
  const title = formatPattern(date, granularity === "months" ? "MMMM yyyy" : "EEE d MMM yyyy");
  return bucket.isOngoing ? t("{title} (so far)", { title }) : title;
}

/**
 * The selected column in numbers, with a link to its bookings. Its previous
 * and next buttons are the keyboard's way through the chart.
 */
export function BucketDetail({
  bucket,
  granularity,
  accountId,
  hasPrevious,
  hasNext,
  onStep,
}: BucketDetailProps) {
  const { start, end } = bucketRange(bucket.key, granularity);
  const query = new URLSearchParams({ start_date: start, end_date: end });
  if (accountId) query.set("account_id", accountId);
  const isMonths = granularity === "months";

  return (
    <div
      aria-live="polite"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg bg-muted/60 py-1.5 pr-1.5 pl-1.5 text-sm"
    >
      <div className="flex items-center">
        <Button
          variant="ghost"
          size="icon"
          aria-label={isMonths ? t("Previous month") : t("Previous day")}
          disabled={!hasPrevious}
          onClick={() => onStep(-1)}
        >
          <ChevronLeft />
        </Button>
        <p className="min-w-36 px-1 text-center font-semibold">
          {bucketTitle(bucket, granularity)}
        </p>
        <Button
          variant="ghost"
          size="icon"
          aria-label={isMonths ? t("Next month") : t("Next day")}
          disabled={!hasNext}
          onClick={() => onStep(1)}
        >
          <ChevronRight />
        </Button>
      </div>
      <dl className="flex flex-wrap gap-x-4 gap-y-1">
        <div className="flex items-center gap-1.5">
          <dt className="text-muted-foreground">{t("Fixed")}</dt>
          <dd>
            <Amount value={bucket.fixed} kind="expense" />
          </dd>
        </div>
        <div className="flex items-center gap-1.5">
          <dt className="text-muted-foreground">{t("Flexible")}</dt>
          <dd>
            <Amount value={bucket.flexible} kind="expense" />
          </dd>
        </div>
      </dl>
      <a
        href={`/dashboard/transactions?${query}`}
        className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-md px-3 font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t("View bookings")}
        <ArrowRight aria-hidden="true" className="size-4" />
      </a>
    </div>
  );
}
