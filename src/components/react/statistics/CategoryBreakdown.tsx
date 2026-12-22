import { ChevronRight, PieChart } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { useApi } from "@/hooks/useApi";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatCurrency, formatPercent } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { CategoryTotal } from "@/shared/types";

import { CategoryDetailDialog } from "./CategoryDetailDialog";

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

/**
 * "By category": each category's spend as a bar, largest first. A bar opens the
 * category's bookings for the same period; "N more" unfolds the rest.
 */
export function CategoryBreakdown({ startDate, endDate, accountId }: CategoryBreakdownProps) {
  const { data, error, isLoading, refetch } = useApi<Breakdown>("/api/statistics/by-category", {
    params: { startDate, endDate, accountId },
    refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
  });
  const { categories: known } = useCategories("expense");
  const [isExpanded, setIsExpanded] = useState(false);
  const [selected, setSelected] = useState<Row | null>(null);

  const all = data?.categories ?? [];
  const visible = isExpanded ? all.length : visibleRows;
  const rows: Row[] = all.slice(0, visible).map((c) => {
    const custom = known.find((k) => k.name === c.category);
    return {
      key: c.category,
      label: getCategoryLabel(c.category),
      emoji: custom?.emoji ?? getCategoryEmoji(c.category),
      amount: c.amount,
      share: c.percentage,
    };
  });
  const rest = all.slice(visible);
  if (rest.length) {
    rows.push({
      key: "_more",
      label: t("{count} more", { count: rest.length }),
      emoji: null,
      amount: rest.reduce((sum, c) => sum + c.amount, 0),
      share: rest.reduce((sum, c) => sum + c.percentage, 0),
    });
  }
  const largest = Math.max(...rows.map((r) => r.amount), 0);

  return (
    <SectionCard
      title={t("By category")}
      description={t("Share of all expenses. Pick one for details.")}
    >
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingSkeleton variant="text" count={4} label={t("Loading categories")} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={PieChart}
          iconKind="neutral"
          title={t("No spending in this period")}
          description={t("Pick another period or account.")}
          className="py-6"
        />
      ) : (
        <ul className="-mx-1 flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.key}>
              <button
                type="button"
                onClick={() => (row.key === "_more" ? setIsExpanded(true) : setSelected(row))}
                aria-label={
                  row.key === "_more"
                    ? t("Show {label} categories", { label: row.label })
                    : t("{label}: {amount}, show details", {
                        label: row.label,
                        amount: formatCurrency(row.amount),
                      })
                }
                className="group grid w-full grid-cols-[minmax(0,1fr)_auto_44px_16px] items-center gap-x-3 gap-y-1.5 rounded-md p-1 text-left text-sm hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid-cols-[140px_minmax(0,1fr)_80px_44px_16px]"
              >
                <span className="truncate">
                  {row.emoji && <span aria-hidden="true">{row.emoji} </span>}
                  {row.label}
                </span>
                <span
                  aria-hidden="true"
                  className="order-last col-span-4 h-2.5 overflow-hidden rounded-full bg-muted sm:order-none sm:col-span-1"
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
                  {formatPercent(row.share / 100)}
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 text-muted-foreground group-hover:text-foreground"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      <CategoryDetailDialog
        category={selected}
        startDate={startDate}
        endDate={endDate}
        accountId={accountId}
        onClose={() => setSelected(null)}
      />
    </SectionCard>
  );
}
