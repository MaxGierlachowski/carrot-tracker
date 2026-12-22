import { ArrowDownRight, ArrowUpRight, Repeat } from "lucide-react";

import { StatCard } from "@/components/react/shared/StatCard";
import { t } from "@/lib/i18n";
import { sumPoints } from "@/lib/statistics";
import type { Statistics } from "@/shared/types";

interface StatisticsKpisProps {
  stats: Statistics;
  /** "6 months", "last 24 months". */
  periodLength: string;
}

/** Fixed and flexible expenses and income over the period. */
export function StatisticsKpis({ stats, periodLength }: StatisticsKpisProps) {
  return (
    <section aria-label={t("Totals")} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        label={t("Fixed expenses")}
        value={sumPoints(stats.static.expenses)}
        kind="expense"
        icon={Repeat}
        iconKind="neutral"
        caption={t("Recurring, {period}", { period: periodLength })}
      />
      <StatCard
        label={t("Flexible expenses")}
        value={sumPoints(stats.dynamic.expenses)}
        kind="expense"
        icon={ArrowDownRight}
        iconKind="brand"
        caption={t("One-time, {period}", { period: periodLength })}
      />
      <StatCard
        label={t("Fixed income")}
        value={sumPoints(stats.static.income)}
        kind="income"
        icon={Repeat}
        caption={t("Recurring, {period}", { period: periodLength })}
      />
      <StatCard
        label={t("Flexible income")}
        value={sumPoints(stats.dynamic.income)}
        kind="income"
        icon={ArrowUpRight}
        caption={t("One-time, {period}", { period: periodLength })}
      />
    </section>
  );
}
