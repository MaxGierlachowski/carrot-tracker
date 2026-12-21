import { t, tn } from "@/lib/i18n";
import { router } from "expo-router";
import { ChartColumn, ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { formatRangeLabel, toDateRange } from "@/lib/filters";
import { formatCurrency, formatPercent } from "@/lib/format";
import { spendingBars } from "@/lib/spendingBars";

import { AiAccuracy } from "~/components/AiAccuracy";
import { ExpensesOverTime } from "~/components/ExpensesChart";
import { FilterBar } from "~/components/FilterBar";
import { Screen } from "~/components/Screen";
import { SpendingBars } from "~/components/SpendingBars";
import { StatCard } from "~/components/StatCard";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { TrackerBar } from "~/components/TrackerBar";
import { Card, CardHeader } from "~/components/ui/card";
import { Icon } from "~/components/ui/icon";
import { Text } from "~/components/ui/text";
import { useFilters } from "~/lib/filters";
import { useSpendingByCategory, useSummary } from "~/lib/queries";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

/** Spending and income for a period, and every category it went to. */
export default function Statistics() {
  const filters = useFilters();
  const summary = useSummary(filters);
  const byCategory = useSpendingByCategory(filters);
  const describe = useDescribeCategory();
  const categories = (byCategory.data?.categories ?? []).filter((c) => c.amount > 0);

  return (
    <Screen
      top={<TrackerBar />}
      title={t("Statistics")}
      subtitle={formatRangeLabel(toDateRange(filters))}
      onRefresh={() => {
        summary.refetch();
        byCategory.refetch();
      }}
      isRefreshing={byCategory.isRefetching}
    >
      <FilterBar />
      <View className="gap-4 px-4 pt-4">
        <View className="flex-row gap-3">
          <StatCard
            className="flex-1"
            label={t("Spent")}
            value={summary.data?.totalExpenses ?? 0}
            kind="expense"
            isLoading={summary.isLoading}
          />
          <StatCard
            className="flex-1"
            label={t("Income")}
            value={summary.data?.totalIncome ?? 0}
            kind="income"
            isLoading={summary.isLoading}
          />
        </View>

        <ExpensesOverTime filters={filters} />

        <Card>
          <CardHeader title={t("Spending by category")} description={t("Largest first")} />
          {byCategory.isLoading ? (
            <LoadingRows count={5} />
          ) : byCategory.error ? (
            <ErrorState error={byCategory.error} onRetry={() => byCategory.refetch()} />
          ) : categories.length === 0 ? (
            <EmptyState icon={ChartColumn} title={t("No spending in this period")} />
          ) : (
            <View className="gap-5 px-5 pb-5">
              <SpendingBars bars={spendingBars(categories, describe)} />
              <View>
                {categories.map((total) => {
                  const category = describe(total.category);
                  return (
                    <Pressable
                      key={total.category}
                      accessibilityRole="button"
                      accessibilityLabel={t("{label}, {amount}. Open", {
                        label: category.label,
                        amount: formatCurrency(total.amount),
                      })}
                      onPress={() =>
                        router.push({
                          pathname: "/category/[name]",
                          params: { name: total.category },
                        })
                      }
                      className="flex-row items-center gap-3 border-t border-border py-3 active:bg-muted"
                    >
                      <Text className="text-lg">{category.emoji}</Text>
                      <View className="flex-1">
                        <Text className="text-base font-medium">{category.label}</Text>
                        <Text variant="caption">
                          {tn("{count} booking", "{count} bookings", total.count)} ·{" "}
                          {formatPercent(total.percentage / 100)}
                        </Text>
                      </View>
                      <Text
                        className="text-sm font-semibold"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        {formatCurrency(total.amount)}
                      </Text>
                      <Icon as={ChevronRight} color="muted-foreground" size={18} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </Card>
        <AiAccuracy />
      </View>
    </Screen>
  );
}
