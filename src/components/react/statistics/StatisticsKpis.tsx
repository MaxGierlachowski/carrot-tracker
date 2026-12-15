import { ArrowDownRight, ArrowUpRight, Repeat } from "lucide-react";

import { StatCard } from "@/components/react/shared/StatCard";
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
    <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <StatCard
        label="Fixed expenses"
        value={sumPoints(stats.static.expenses)}
        kind="expense"
        icon={Repeat}
        iconKind="neutral"
        caption={`Recurring, ${periodLength}`}
      />
      <StatCard
        label="Flexible expenses"
        value={sumPoints(stats.dynamic.expenses)}
        kind="expense"
        icon={ArrowDownRight}
        iconKind="brand"
        caption={`One-time, ${periodLength}`}
      />
      <StatCard
        label="Fixed income"
        value={sumPoints(stats.static.income)}
        kind="income"
        icon={Repeat}
        caption={`Recurring, ${periodLength}`}
      />
      <StatCard
        label="Flexible income"
        value={sumPoints(stats.dynamic.income)}
        kind="income"
        icon={ArrowUpRight}
        caption={`One-time, ${periodLength}`}
      />
    </section>
  );
}
