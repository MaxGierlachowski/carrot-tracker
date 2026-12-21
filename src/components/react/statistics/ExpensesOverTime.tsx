import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis } from "recharts";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatSignedCurrency } from "@/lib/format";
import { msg, t } from "@/lib/i18n";
import {
  bucketKeys,
  bucketLabel,
  type Granularity,
  type StackedBucket,
  stackExpenses,
} from "@/lib/statistics";
import type { Statistics } from "@/shared/types";

import { BucketDetail } from "./BucketDetail";
import { ChartLegend } from "./ChartLegend";
import { ChartTooltip } from "./ChartTooltip";

export interface StatisticsPeriod {
  start: string;
  end: string;
  /** The last day with counted bookings: the end, or today when sooner. */
  chartEnd: string;
  accountId: string | null;
}

interface ExpensesOverTimeProps {
  stats: Statistics;
  granularity: Granularity;
  onGranularityChange: (granularity: Granularity) => void;
  period: StatisticsPeriod;
}

export interface ChartBucket extends StackedBucket {
  label: string;
  /** The current, unfinished month or day. */
  isOngoing: boolean;
}

const series = [
  { key: "fixed", label: msg("Fixed"), color: "var(--chart-3)" },
  { key: "flexible", label: msg("Flexible"), color: "var(--chart-1)" },
] as const;

const expense = (n: number) => formatSignedCurrency(n, "expense", { decimals: false });

/** The stacked fixed/flexible column chart; selecting a column shows its totals and bookings. */
export function ExpensesOverTime({
  stats,
  granularity,
  onGranularityChange,
  period,
}: ExpensesOverTimeProps) {
  const buckets = useMemo<ChartBucket[]>(() => {
    // The response can lag a granularity switch by a render; its own keys win.
    const keys = bucketKeys(period.start, period.chartEnd, stats.granularity);
    const spansYears = period.start.slice(0, 4) !== period.chartEnd.slice(0, 4);
    const current = stats.granularity === "months" ? period.chartEnd.slice(0, 7) : period.chartEnd;
    const isOngoing = period.end > period.chartEnd;
    return stackExpenses(stats, keys).map((b) => ({
      ...b,
      label: bucketLabel(b.key, stats.granularity, spansYears),
      isOngoing: isOngoing && b.key === current,
    }));
  }, [stats, period.start, period.chartEnd, period.end]);

  const [selected, setSelected] = useState(buckets.length - 1);
  // A new period or grouping starts on its latest column.
  useEffect(() => setSelected(buckets.length - 1), [buckets.length, stats.granularity]);
  const active = buckets[Math.min(selected, buckets.length - 1)];

  const summary = buckets
    .map((b) =>
      t("{label}: fixed {fixed}, flexible {flexible}", {
        label: b.label,
        fixed: expense(b.fixed),
        flexible: expense(b.flexible),
      }),
    )
    .join("; ");

  return (
    <SectionCard
      title={t("Expenses over time")}
      description={t("Stacked by fixed and flexible. Select a bar to see its bookings.")}
      action={
        <ToggleGroup
          type="single"
          aria-label={t("Group by")}
          value={granularity}
          onValueChange={(value) => value && onGranularityChange(value as Granularity)}
        >
          <ToggleGroupItem value="days">{t("Days")}</ToggleGroupItem>
          <ToggleGroupItem value="months">{t("Months")}</ToggleGroupItem>
        </ToggleGroup>
      }
      contentClassName="flex flex-col gap-3"
    >
      <ChartLegend items={series} />
      <div
        role="img"
        aria-label={
          stats.granularity === "days"
            ? t("Expenses by day. {summary}", { summary })
            : t("Expenses by month. {summary}", { summary })
        }
      >
        <ResponsiveContainer width="100%" height={220} minWidth={0}>
          <BarChart
            data={buckets}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
            barCategoryGap={buckets.length > 31 ? 1 : 14}
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
              tickFormatter={(label: string, index: number) =>
                buckets[index]?.isOngoing && stats.granularity === "months"
                  ? t("{label} (so far)", { label })
                  : label
              }
              minTickGap={16}
            />
            <Tooltip cursor={{ fill: "var(--muted)" }} content={<ChartTooltip series={series} />} />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={t(s.label)}
                stackId="expenses"
                fill={s.color}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
                isAnimationActive={false}
                className="cursor-pointer"
                onClick={(_, index) => setSelected(index)}
              >
                {buckets.map((b, index) => (
                  <Cell
                    key={b.key}
                    stroke={index === selected ? "var(--ring)" : undefined}
                    strokeWidth={index === selected ? 2 : 0}
                  />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {active && (
        <BucketDetail
          bucket={active}
          granularity={stats.granularity}
          accountId={period.accountId}
          hasPrevious={selected > 0}
          hasNext={selected < buckets.length - 1}
          onStep={(step) => setSelected((i) => Math.max(0, Math.min(buckets.length - 1, i + step)))}
        />
      )}
    </SectionCard>
  );
}
