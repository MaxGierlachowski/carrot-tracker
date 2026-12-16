import { formatSignedCurrency } from "@/lib/format";
import { isSeriesActive, monthlyEquivalent } from "@/lib/recurring/summary";
import type { MerchantSummary, RecurringTemplate, TransactionType } from "@/shared/types";

import { SeriesRow } from "./SeriesRow";

/** What a row needs beyond its series, shared by every row. */
export interface SeriesContext {
  today: string;
  accountName: (id: string | null) => string | null;
  categoryEmoji: (name: string) => string | null;
  merchantOf: (seriesId: string) => MerchantSummary | null;
  onEdit: (series: RecurringTemplate) => void;
  onEnd: (series: RecurringTemplate) => void;
  onMerge: (series: RecurringTemplate) => void;
}

interface SeriesGroupProps {
  title: string;
  type: TransactionType;
  series: RecurringTemplate[];
  context: SeriesContext;
}

/** One direction's series under a header with their monthly total. */
export function SeriesGroup({ title, type, series, context }: SeriesGroupProps) {
  const monthly = series
    .filter((s) => isSeriesActive(s, context.today))
    .reduce((sum, s) => sum + monthlyEquivalent(s), 0);
  const headingId = `series-${type}`;

  return (
    <div role="group" aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-3 border-b bg-muted/60 px-5 py-2.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        <h2 id={headingId}>
          {title} · {series.length}
        </h2>
        <p className="tabular-nums">
          {formatSignedCurrency(monthly, type)} <span aria-hidden="true">/</span>
          <span className="sr-only">per</span> month
        </p>
      </div>
      <ul>
        {series.map((s) => (
          <SeriesRow key={s.id} series={s} context={context} />
        ))}
      </ul>
    </div>
  );
}
