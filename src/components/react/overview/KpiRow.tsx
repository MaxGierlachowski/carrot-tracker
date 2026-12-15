import { ArrowDownRight, ArrowLeftRight, ArrowUpRight } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { IconTile } from "@/components/react/shared/IconTile";
import { StatCard } from "@/components/react/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { type PreviousSummary, useSummaryComparison } from "@/hooks/useSummary";
import { type Filters, formatRangeLabel, toDateRange } from "@/lib/filters";
import { formatCurrency } from "@/lib/format";

interface KpiRowProps {
  filters: Filters;
}

/** Spending now against before: `12% less` / `8% more`, or nothing to compare. */
function spendingTrend(current: number, previous: PreviousSummary | undefined) {
  if (!previous || previous.totalExpenses === 0) return null;
  const change = (current - previous.totalExpenses) / previous.totalExpenses;
  const percent = Math.round(Math.abs(change) * 100);
  return { percent, isLess: change <= 0, label: `${percent}% ${change <= 0 ? "less" : "more"}` };
}

/** The summary KPIs: Balance (hero), Spent with a trend, Income, Transferred. */
export function KpiRow({ filters }: KpiRowProps) {
  const { summary, previous, isLoading } = useSummaryComparison(filters);
  const range = toDateRange(filters);
  const period = range ? `in ${formatRangeLabel(range)}` : "across all time";
  const previousLabel = previous && formatRangeLabel(toDateRange(previous), { short: true });
  const spent = summary?.totalExpenses ?? 0;
  const trend = spendingTrend(spent, previous);

  return (
    <section
      aria-label="Summary"
      className="grid grid-cols-2 gap-3 lg:grid-cols-[1.25fr_1fr_1fr_1fr] lg:gap-4"
    >
      <StatCard
        variant="hero"
        label="Balance"
        value={summary?.balance ?? 0}
        kind="neutral"
        caption={`Income minus spending ${period}`}
        isLoading={isLoading}
        className="col-span-2 lg:col-span-1"
      />
      <StatCard
        label="Spent"
        value={spent}
        kind="expense"
        icon={ArrowDownRight}
        iconKind="expense"
        isLoading={isLoading}
        className="max-lg:hidden"
        trend={
          trend && (
            <Badge variant={trend.isLess ? "income" : "expense"}>
              {trend.isLess ? <ArrowDownRight /> : <ArrowUpRight />}
              {trend.label}
            </Badge>
          )
        }
        caption={
          previous ? `vs. ${formatCurrency(previous.totalExpenses)} in ${previousLabel}` : undefined
        }
      />
      <StatCard
        label="Spent"
        value={spent}
        kind="expense"
        isLoading={isLoading}
        className="p-4 lg:hidden"
        caption={trend ? `${trend.label} than ${previousLabel}` : undefined}
      />
      <StatCard
        label="Income"
        value={summary?.totalIncome ?? 0}
        kind="income"
        icon={ArrowUpRight}
        iconKind="income"
        isLoading={isLoading}
        className="max-lg:hidden"
        caption={
          previous ? `vs. ${formatCurrency(previous.totalIncome)} in ${previousLabel}` : undefined
        }
      />
      <StatCard
        label="Income"
        value={summary?.totalIncome ?? 0}
        kind="income"
        isLoading={isLoading}
        className="p-4 lg:hidden"
        caption={
          previous ? `vs. ${formatCurrency(previous.totalIncome)} in ${previousLabel}` : undefined
        }
      />
      <StatCard
        label="Transferred"
        value={summary?.transferAmount ?? 0}
        kind="transfer"
        icon={ArrowLeftRight}
        iconKind="transfer"
        isLoading={isLoading}
        className="max-lg:hidden"
        caption="Between your own accounts, not counted"
      />
      <div className="col-span-2 flex items-center gap-3 rounded-xl border bg-card px-4 py-3 lg:hidden">
        <IconTile icon={ArrowLeftRight} kind="transfer" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Transferred</p>
          <p className="text-xs text-muted-foreground">Own accounts, not counted</p>
        </div>
        {isLoading ? (
          <Skeleton className="h-4 w-16" />
        ) : (
          <Amount value={summary?.transferAmount ?? 0} kind="transfer" />
        )}
      </div>
    </section>
  );
}
