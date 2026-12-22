import { ArrowDownRight, ArrowLeftRight, ArrowUpRight } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { IconTile } from "@/components/react/shared/IconTile";
import { StatCard } from "@/components/react/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { type PreviousSummary, useSummaryComparison } from "@/hooks/useSummary";
import { type Filters, formatRangeLabel, toDateRange } from "@/lib/filters";
import { formatCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";

interface KpiRowProps {
  filters: Filters;
}

/** Spending now against before: `12% less` / `8% more`, or nothing to compare. */
function spendingTrend(current: number, previous: PreviousSummary | undefined) {
  if (!previous || previous.totalExpenses === 0) return null;
  const change = (current - previous.totalExpenses) / previous.totalExpenses;
  const percent = Math.round(Math.abs(change) * 100);
  return { percent, isLess: change <= 0 };
}

/** The summary KPIs: Balance (hero), Spent with a trend, Income, Transferred. */
export function KpiRow({ filters }: KpiRowProps) {
  const { summary, previous, isLoading } = useSummaryComparison(filters);
  const range = toDateRange(filters);
  const balanceCaption = range
    ? t("Income minus spending in {period}", { period: formatRangeLabel(range) })
    : t("Income minus spending across all time");
  const previousLabel = previous && formatRangeLabel(toDateRange(previous), { short: true });
  const spent = summary?.totalExpenses ?? 0;
  const trend = spendingTrend(spent, previous);
  const versus = (amount: number) =>
    t("vs. {amount} in {period}", { amount: formatCurrency(amount), period: previousLabel });

  return (
    <section
      aria-label={t("Summary")}
      className="grid grid-cols-2 gap-3 lg:grid-cols-[1.25fr_1fr_1fr_1fr] lg:gap-4"
    >
      <StatCard
        variant="hero"
        label={t("Balance")}
        value={summary?.balance ?? 0}
        kind="neutral"
        caption={balanceCaption}
        isLoading={isLoading}
        className="col-span-2 lg:col-span-1"
      />
      <StatCard
        label={t("Spent")}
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
              {trend.isLess
                ? t("{percent}% less", { percent: trend.percent })
                : t("{percent}% more", { percent: trend.percent })}
            </Badge>
          )
        }
        caption={previous ? versus(previous.totalExpenses) : undefined}
      />
      <StatCard
        label={t("Spent")}
        value={spent}
        kind="expense"
        isLoading={isLoading}
        className="p-4 lg:hidden"
        caption={
          trend
            ? trend.isLess
              ? t("{percent}% less than {period}", {
                  percent: trend.percent,
                  period: previousLabel,
                })
              : t("{percent}% more than {period}", {
                  percent: trend.percent,
                  period: previousLabel,
                })
            : undefined
        }
      />
      <StatCard
        label={t("Income")}
        value={summary?.totalIncome ?? 0}
        kind="income"
        icon={ArrowUpRight}
        iconKind="income"
        isLoading={isLoading}
        className="max-lg:hidden"
        caption={previous ? versus(previous.totalIncome) : undefined}
      />
      <StatCard
        label={t("Income")}
        value={summary?.totalIncome ?? 0}
        kind="income"
        isLoading={isLoading}
        className="p-4 lg:hidden"
        caption={previous ? versus(previous.totalIncome) : undefined}
      />
      <StatCard
        label={t("Transferred")}
        value={summary?.transferAmount ?? 0}
        kind="transfer"
        icon={ArrowLeftRight}
        iconKind="transfer"
        isLoading={isLoading}
        className="max-lg:hidden"
        caption={t("Between your own accounts, not counted")}
      />
      <div className="col-span-2 flex items-center gap-3 rounded-xl border bg-card px-4 py-3 lg:hidden">
        <IconTile icon={ArrowLeftRight} kind="transfer" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{t("Transferred")}</p>
          <p className="text-xs text-muted-foreground">{t("Own accounts, not counted")}</p>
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
