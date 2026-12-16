import { ChartColumn } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { formatCurrency, formatPercent } from "@/lib/format";
import { spendingBars } from "@/lib/spendingBars";

import { PeriodChips } from "~/components/PeriodChips";
import { Screen } from "~/components/Screen";
import { SpendingBars } from "~/components/SpendingBars";
import { StatCard } from "~/components/StatCard";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { TrackerBar } from "~/components/TrackerBar";
import { Card, CardHeader } from "~/components/ui/card";
import { Text } from "~/components/ui/text";
import { type Period, periodFilters, periodLabel } from "~/lib/period";
import { useSpendingByCategory, useSummary } from "~/lib/queries";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

/** Spending and income for a period, and every category it went to. */
export default function Statistics() {
  const [period, setPeriod] = useState<Period>("month");
  const filters = periodFilters(period);
  const summary = useSummary(filters);
  const byCategory = useSpendingByCategory(filters);
  const describe = useDescribeCategory();
  const categories = (byCategory.data?.categories ?? []).filter((c) => c.amount > 0);

  return (
    <Screen
      top={<TrackerBar />}
      title="Statistics"
      subtitle={periodLabel(filters)}
      onRefresh={() => {
        summary.refetch();
        byCategory.refetch();
      }}
      isRefreshing={byCategory.isRefetching}
    >
      <PeriodChips value={period} onChange={setPeriod} />
      <View className="gap-4 px-4 pt-4">
        <View className="flex-row gap-3">
          <StatCard
            className="flex-1"
            label="Spent"
            value={summary.data?.totalExpenses ?? 0}
            kind="expense"
            isLoading={summary.isLoading}
          />
          <StatCard
            className="flex-1"
            label="Income"
            value={summary.data?.totalIncome ?? 0}
            kind="income"
            isLoading={summary.isLoading}
          />
        </View>

        <Card>
          <CardHeader title="Spending by category" description="Largest first" />
          {byCategory.isLoading ? (
            <LoadingRows count={5} />
          ) : byCategory.error ? (
            <ErrorState error={byCategory.error} onRetry={() => byCategory.refetch()} />
          ) : categories.length === 0 ? (
            <EmptyState icon={ChartColumn} title="No spending in this period" />
          ) : (
            <View className="gap-5 px-5 pb-5">
              <SpendingBars bars={spendingBars(categories, describe)} />
              <View>
                {categories.map((total) => {
                  const category = describe(total.category);
                  return (
                    <View
                      key={total.category}
                      className="flex-row items-center gap-3 border-t border-border py-3"
                    >
                      <Text className="text-lg">{category.emoji}</Text>
                      <View className="flex-1">
                        <Text className="text-base font-medium">{category.label}</Text>
                        <Text variant="caption">
                          {total.count} {total.count === 1 ? "booking" : "bookings"} ·{" "}
                          {formatPercent(total.percentage / 100)}
                        </Text>
                      </View>
                      <Text
                        className="text-sm font-semibold"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {formatCurrency(total.amount)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}
        </Card>
      </View>
    </Screen>
  );
}
