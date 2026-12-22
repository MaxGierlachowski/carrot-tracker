import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApi } from "@/hooks/useApi";
import { useListLookups } from "@/hooks/useListLookups";
import type { Filters } from "@/lib/filters";
import { formatCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import { spendingBars } from "@/lib/spendingBars";
import { cn } from "@/lib/utils";
import type { CategoryTotal } from "@/shared/types";

interface SpendingCardProps {
  filters: Filters;
  /** The period and account query, carried over to Statistics. */
  query: string;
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

  const bars = spendingBars(data?.categories ?? [], categoryOf);

  return (
    <SectionCard
      title={t("Where the money went")}
      description={t("Top categories this period")}
      action={
        <Button variant="outline" size="sm" asChild>
          <a href={`/dashboard/statistics${query}`}>{t("Open statistics")}</a>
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
          {t("No spending in this period.")}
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
                  style={{ width: `${bar.fill * 100}%` }}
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
