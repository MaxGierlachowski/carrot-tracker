import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { useListLookups } from "@/hooks/useListLookups";
import type { Filters } from "@/lib/filters";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CategoryTotal } from "@/shared/types";

interface SpendingCardProps {
  filters: Filters;
  /** The period and account query, carried over to Statistics. */
  query: string;
}

/** The four largest categories take a chart colour each; the rest share one bar. */
const barColors = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4"];
const topCount = 4;

interface Bar {
  key: string;
  label: string;
  emoji?: string;
  amount: number;
  color: string;
  isRest?: boolean;
}

/** "Where the money went": the top categories of the period as bars. */
export function SpendingCard({ filters, query }: SpendingCardProps) {
  const { categoryOf } = useListLookups();
  const { data, isLoading, error } = useApi<{ categories: CategoryTotal[]; total: number }>(
    "/api/statistics/by-category",
    {
      params: {
        startDate: filters.startDate,
        endDate: filters.endDate,
        accountId: filters.accountId,
      },
      refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
    },
  );

  const totals = (data?.categories ?? []).filter((t) => t.amount > 0);
  const rest = totals.slice(topCount);
  const bars: Bar[] = totals.slice(0, topCount).map((t, i) => {
    const category = categoryOf(t.category);
    return {
      key: t.category,
      label: category.label,
      emoji: category.emoji,
      amount: t.amount,
      color: barColors[i]!,
    };
  });
  if (rest.length) {
    bars.push({
      key: "rest",
      label: `${rest.length} more`,
      amount: rest.reduce((sum, t) => sum + t.amount, 0),
      color: "bg-input",
      isRest: true,
    });
  }
  const largest = Math.max(...bars.map((b) => b.amount), 1);

  return (
    <SectionCard
      title="Where the money went"
      description="Top categories this period"
      action={
        <Button variant="outline" size="sm" asChild>
          <a href={`/dashboard/statistics${query}`}>Open statistics</a>
        </Button>
      }
    >
      {isLoading ? (
        <div className="grid gap-3.5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-5" />
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-expense">{error}</p>
      ) : bars.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          No spending in this period.
        </p>
      ) : (
        <ul className="grid gap-3.5">
          {bars.map((bar) => (
            <li key={bar.key} className="flex items-center gap-3 text-sm">
              <span
                className={cn(
                  "w-[150px] shrink-0 truncate max-sm:w-[110px]",
                  bar.isRest && "text-muted-foreground",
                )}
              >
                {bar.emoji && <span aria-hidden="true">{bar.emoji} </span>}
                {bar.label}
              </span>
              <span aria-hidden="true" className="h-2 flex-1 rounded-full bg-muted">
                <span
                  className={cn("block h-full rounded-full", bar.color)}
                  style={{ width: `${(bar.amount / largest) * 100}%` }}
                />
              </span>
              <span className="w-[90px] shrink-0 text-right font-semibold tabular-nums">
                {formatCurrency(bar.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
