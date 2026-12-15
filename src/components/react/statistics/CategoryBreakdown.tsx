import { PieChart } from "lucide-react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { useApi } from "@/hooks/useApi";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatCurrency } from "@/lib/format";
import type { CategoryTotal } from "@/shared/types";

interface CategoryBreakdownProps {
  startDate: string;
  endDate: string;
  accountId: string | null;
}

interface Breakdown {
  categories: CategoryTotal[];
  total: number;
}

/** Rows beyond this fold into one "N more" row. */
const visibleRows = 6;

interface Row {
  key: string;
  label: string;
  emoji: string | null;
  amount: number;
  share: number;
}

/** "By category": each category's spend as a bar, largest first. */
export function CategoryBreakdown({ startDate, endDate, accountId }: CategoryBreakdownProps) {
  const { data, error, isLoading, refetch } = useApi<Breakdown>("/api/statistics/by-category", {
    params: { startDate, endDate, accountId },
    refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
  });
  const { categories: known } = useCategories("expense");

  const rows: Row[] = (data?.categories ?? []).slice(0, visibleRows).map((c) => {
    const custom = known.find((k) => k.name === c.category);
    return {
      key: c.category,
      label: getCategoryLabel(c.category),
      emoji: custom?.emoji ?? getCategoryEmoji(c.category),
      amount: c.amount,
      share: c.percentage,
    };
  });
  const rest = (data?.categories ?? []).slice(visibleRows);
  if (rest.length) {
    rows.push({
      key: "_more",
      label: `${rest.length} more`,
      emoji: null,
      amount: rest.reduce((sum, c) => sum + c.amount, 0),
      share: rest.reduce((sum, c) => sum + c.percentage, 0),
    });
  }
  const largest = Math.max(...rows.map((r) => r.amount), 0);

  return (
    <SectionCard title="By category" description="Share of all expenses">
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingSkeleton variant="text" count={4} label="Loading categories" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={PieChart}
          iconKind="neutral"
          title="No spending in this period"
          description="Pick another period or account."
          className="py-6"
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li
              key={row.key}
              className="grid grid-cols-[minmax(0,1fr)_auto_44px] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[140px_minmax(0,1fr)_80px_44px]"
            >
              <span className="truncate">
                {row.emoji && <span aria-hidden="true">{row.emoji} </span>}
                {row.label}
              </span>
              <span
                aria-hidden="true"
                className="order-last col-span-3 h-2.5 overflow-hidden rounded-full bg-muted sm:order-none sm:col-span-1"
              >
                <span
                  className={
                    row.key === "_more" ? "block h-full bg-input" : "block h-full bg-chart-1"
                  }
                  style={{ width: `${largest ? (row.amount / largest) * 100 : 0}%` }}
                />
              </span>
              <span className="text-right font-semibold tabular-nums">
                {formatCurrency(row.amount, { decimals: false })}
              </span>
              <span className="text-right text-xs text-muted-foreground tabular-nums">
                {Math.round(row.share)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
