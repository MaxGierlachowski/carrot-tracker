import { subMonths } from "date-fns";
import { useState } from "react";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { useApi } from "@/hooks/useApi";
import { useFilters } from "@/hooks/useFilters";
import { toDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import { type Granularity, periodLength } from "@/lib/statistics";
import type { Statistics } from "@/shared/types";

import { AiAccuracyCard } from "./AiAccuracyCard";
import { CategoryBreakdown } from "./CategoryBreakdown";
import { ExpensesOverTime } from "./ExpensesOverTime";
import { StatisticsKpis } from "./StatisticsKpis";

interface StatisticsContentProps {
  initialStartDate?: string;
  initialEndDate?: string;
  initialAccountId?: string | null;
}

/** "All time" in the FilterBar: charted as the last two years, and said so. */
const allTimeMonths = 24;

export default function StatisticsContent({
  initialStartDate,
  initialEndDate,
  initialAccountId = null,
}: StatisticsContentProps) {
  const filters = useFilters({
    startDate: initialStartDate,
    endDate: initialEndDate,
    accountId: initialAccountId,
  });
  const [granularity, setGranularity] = useState<Granularity>("months");

  const today = toDateString(new Date());
  const isAllTime = !filters.startDate || !filters.endDate;
  const start = filters.startDate ?? toDateString(subMonths(new Date(), allTimeMonths));
  const end = filters.endDate ?? today;
  const period = {
    start,
    end,
    // The API counts nothing after today, so neither does the chart.
    chartEnd: end < today ? end : today,
    length: isAllTime
      ? t("last {count} months", { count: allTimeMonths })
      : periodLength(start, end),
    accountId: filters.accountId,
  };

  const { data, error, isLoading, refetch } = useApi<Statistics>("/api/statistics", {
    params: { granularity, startDate: start, endDate: end, accountId: filters.accountId },
    refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
  });

  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <LoadingSkeleton variant="cards" count={4} label={t("Loading statistics")} />
      ) : (
        <>
          <StatisticsKpis stats={data} periodLength={period.length} />
          <ExpensesOverTime
            stats={data}
            granularity={granularity}
            onGranularityChange={setGranularity}
            period={period}
          />
        </>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <CategoryBreakdown startDate={start} endDate={end} accountId={filters.accountId} />
        <AiAccuracyCard />
      </div>
    </div>
  );
}
