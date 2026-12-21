import { type Message, msg, t } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { subMonths } from "date-fns";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import type { Filters } from "@/lib/filters";
import { formatCurrency, toDateString } from "@/lib/format";
import {
  bucketKeys,
  bucketLabel,
  type Granularity,
  periodLength,
  stackExpenses,
  sumPoints,
} from "@/lib/statistics";
import type { Statistics } from "@/shared/types";

import { api } from "~/lib/api";

import { StatCard } from "./StatCard";
import { ErrorState, LoadingRows } from "./States";
import { Card, CardHeader } from "./ui/card";
import { Segmented } from "./ui/segmented";
import { Text } from "./ui/text";

/** "All time" is charted as the last two years, as on the web. */
const allTimeMonths = 24;
const chartHeight = 140;

const granularityOptions: { value: Granularity; label: Message }[] = [
  { value: "months", label: msg("Months") },
  { value: "days", label: msg("Days") },
];

/** The web's Statistics KPIs and "Expenses over time": fixed and flexible, per month or day. */
export function ExpensesOverTime({ filters }: { filters: Filters }) {
  const [granularity, setGranularity] = useState<Granularity>("months");
  const today = toDateString(new Date());
  const isAllTime = !filters.startDate || !filters.endDate;
  const start = filters.startDate ?? toDateString(subMonths(new Date(), allTimeMonths));
  const end = filters.endDate ?? today;
  const length = isAllTime
    ? t("last {count} months", { count: allTimeMonths })
    : periodLength(start, end);
  const stats = useQuery({
    queryKey: ["statistics", granularity, start, end, filters.accountId],
    queryFn: () =>
      api.get<Statistics>("/api/statistics", {
        granularity,
        startDate: start,
        endDate: end,
        accountId: filters.accountId ?? undefined,
      }),
  });

  if (stats.isLoading) return <LoadingRows count={3} />;
  if (stats.error || !stats.data) {
    return <ErrorState error={stats.error} onRetry={() => stats.refetch()} />;
  }
  const data = stats.data;
  // The API counts nothing after today, so neither does the chart.
  const keys = bucketKeys(start, end < today ? end : today, granularity);
  const buckets = stackExpenses(data, keys);
  const max = Math.max(1, ...buckets.map((b) => b.fixed + b.flexible));
  const spansYears = keys.length > 0 && keys[0].slice(0, 4) !== keys[keys.length - 1].slice(0, 4);

  return (
    <View className="gap-3">
      <View className="flex-row gap-3">
        <StatCard
          className="flex-1"
          label={t("Fixed expenses")}
          value={sumPoints(data.static.expenses)}
          kind="expense"
          caption={t("Recurring, {period}", { period: length })}
        />
        <StatCard
          className="flex-1"
          label={t("Flexible expenses")}
          value={sumPoints(data.dynamic.expenses)}
          kind="expense"
          caption={t("One-time, {period}", { period: length })}
        />
      </View>
      <View className="flex-row gap-3">
        <StatCard
          className="flex-1"
          label={t("Fixed income")}
          value={sumPoints(data.static.income)}
          kind="income"
          caption={t("Recurring, {period}", { period: length })}
        />
        <StatCard
          className="flex-1"
          label={t("Flexible income")}
          value={sumPoints(data.dynamic.income)}
          kind="income"
          caption={t("One-time, {period}", { period: length })}
        />
      </View>

      <Card>
        <CardHeader
          title={t("Expenses over time")}
          description={t("Fixed from series, flexible one-off")}
        />
        <View className="gap-3 px-5 pb-5">
          <Segmented
            label={t("Group by")}
            value={granularity}
            options={granularityOptions}
            onChange={setGranularity}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row items-end gap-1.5" style={{ height: chartHeight + 20 }}>
              {buckets.map((b) => {
                const total = b.fixed + b.flexible;
                return (
                  <View
                    key={b.key}
                    accessible
                    accessibilityLabel={t("{period}: {total}, fixed {fixed}", {
                      period: bucketLabel(b.key, granularity, spansYears),
                      total: formatCurrency(total),
                      fixed: formatCurrency(b.fixed),
                    })}
                    className="w-7 items-center gap-1"
                  >
                    <View className="w-5 justify-end" style={{ height: chartHeight }}>
                      <View
                        className="rounded-t-sm bg-chart-1"
                        style={{ height: (b.flexible / max) * chartHeight }}
                      />
                      <View
                        className="bg-chart-3"
                        style={{ height: (b.fixed / max) * chartHeight }}
                      />
                    </View>
                    <Text className="text-[10px] text-muted-foreground" numberOfLines={1}>
                      {bucketLabel(b.key, granularity, spansYears)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
          <View className="flex-row gap-4">
            <Legend className="bg-chart-3" label={t("Fixed")} />
            <Legend className="bg-chart-1" label={t("Flexible")} />
          </View>
        </View>
      </Card>
    </View>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className={`size-2.5 rounded-sm ${className}`} />
      <Text variant="caption">{label}</Text>
    </View>
  );
}
