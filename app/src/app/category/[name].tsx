import { t, tn } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { formatRangeLabel, toDateRange } from "@/lib/filters";
import { formatCurrency, formatPercent } from "@/lib/format";
import { compactSubLine } from "@/lib/rowDisplay";
import type { CategoryDetail, CategoryShare } from "@/shared/types";

import { Amount } from "~/components/Amount";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { TransactionItem } from "~/components/TransactionItem";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { useFilters } from "~/lib/filters";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

/** Bookings shown before "Show all", and shares per ranking, as on the web. */
const firstBookings = 15;
const topShares = 5;

/** The web's CategoryDetailDialog: one category in the chosen period, opened from Statistics. */
export default function CategoryScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const filters = useFilters();
  const describe = useDescribeCategory();
  const category = describe(name);
  const [isShowingAll, setIsShowingAll] = useState(false);
  const { startDate, endDate, accountId } = filters;
  const { data, error, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ["statistics", "category", name, startDate, endDate, accountId],
    queryFn: () =>
      api.get<CategoryDetail>("/api/statistics/category", {
        category: name,
        startDate,
        endDate,
        accountId,
      }),
  });

  const title = `${category.emoji} ${category.label}`;
  if (isLoading) return <LoadingRows />;
  if (error || !data) return <ErrorState error={error} onRetry={() => refetch()} />;

  const bookings = isShowingAll ? data.transactions : data.transactions.slice(0, firstBookings);

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      <Stack.Screen options={{ title }} />
      <Text variant="caption">{formatRangeLabel(toDateRange(filters))}</Text>

      <View className="flex-row gap-3 rounded-xl bg-muted p-4">
        <View className="flex-[1.7] gap-0.5">
          <Text variant="caption">{t("Spent")}</Text>
          <Amount value={data.total} kind="expense" size="kpi" />
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="caption">{t("Bookings")}</Text>
          <Text className="text-2xl font-semibold">{data.count}</Text>
        </View>
        <View className="flex-1 gap-0.5">
          <Text variant="caption">{t("Share")}</Text>
          <Text className="text-2xl font-semibold">{Math.round(data.percentage)}%</Text>
        </View>
      </View>

      {data.count > 0 && (
        <>
          <Ranking title={t("Top merchants")} shares={data.merchants} />
          <Ranking title={t("Top accounts")} shares={data.accounts} />
        </>
      )}

      <Card className="overflow-hidden">
        <CardHeader title={t("Bookings, largest first")} />
        {data.transactions.length === 0 ? (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">
            {t("No bookings in this period.")}
          </Text>
        ) : (
          <View className="border-t border-border">
            {bookings.map((row) => (
              <TransactionItem
                key={row.id}
                row={row}
                sub={compactSubLine(row, describe)}
                onPress={() =>
                  router.push({ pathname: "/transaction/[id]", params: { id: row.id } })
                }
              />
            ))}
          </View>
        )}
      </Card>
      {!isShowingAll && data.transactions.length > firstBookings && (
        <Button variant="outline" onPress={() => setIsShowingAll(true)}>
          {t("Show all {count}", { count: data.transactions.length })}
        </Button>
      )}
    </Page>
  );
}

function Ranking({ title, shares }: { title: string; shares: CategoryShare[] }) {
  const top = shares.slice(0, topShares);
  const largest = top[0]?.amount ?? 0;
  return (
    <Card className="gap-3 p-4">
      <Text variant="overline" accessibilityRole="header">
        {title}
      </Text>
      {top.map((share) => (
        <View key={`${share.id}:${share.name}`} className="gap-1">
          <View className="flex-row justify-between gap-3">
            <Text className="flex-1 text-sm" numberOfLines={1}>
              {share.name}
            </Text>
            <Text className="text-sm font-semibold">
              {formatCurrency(share.amount, { decimals: false })}
            </Text>
          </View>
          <View className="h-1.5 overflow-hidden rounded-full bg-muted">
            <View
              className="h-full bg-chart-1"
              style={{ width: `${largest ? (share.amount / largest) * 100 : 0}%` }}
            />
          </View>
          <Text variant="caption">
            {tn("{count} booking", "{count} bookings", share.count)} ·{" "}
            {formatPercent(share.percentage / 100)}
          </Text>
        </View>
      ))}
    </Card>
  );
}
