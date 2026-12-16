import { router } from "expo-router";
import { ArrowLeftRight, Receipt } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { formatDue, frequencyLabel } from "@/lib/transactionDisplay";
import { spendingBars } from "@/lib/spendingBars";

import { AddButton } from "~/components/AddButton";
import { Amount } from "~/components/Amount";
import { DayList } from "~/components/DayList";
import { IconTile } from "~/components/IconTile";
import { MerchantAvatar } from "~/components/MerchantAvatar";
import { PeriodChips } from "~/components/PeriodChips";
import { Screen } from "~/components/Screen";
import { SpendingBars } from "~/components/SpendingBars";
import { StatCard } from "~/components/StatCard";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { TrackerBar } from "~/components/TrackerBar";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { Text } from "~/components/ui/text";
import { type Period, periodFilters, periodLabel } from "~/lib/period";
import { useSpendingByCategory, useSummary, useTransactionList, useUpcoming } from "~/lib/queries";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

/** The web's Overview on a phone: KPIs, recent bookings, where the money went, coming up. */
export default function Overview() {
  const [period, setPeriod] = useState<Period>("month");
  const filters = periodFilters(period);
  const summary = useSummary(filters);
  const recent = useTransactionList({ startDate: filters.startDate, endDate: filters.endDate });
  const byCategory = useSpendingByCategory(filters);
  const upcoming = useUpcoming(14);
  const describe = useDescribeCategory();

  const label = periodLabel(filters);
  const rows = recent.data?.pages[0]?.data.slice(0, 8) ?? [];
  const total = recent.data?.pages[0]?.total ?? 0;
  const bars = spendingBars(byCategory.data?.categories ?? [], describe);
  const isRefreshing = summary.isRefetching || recent.isRefetching;

  const refresh = () => {
    summary.refetch();
    recent.refetch();
    byCategory.refetch();
    upcoming.refetch();
  };

  return (
    <View className="flex-1">
      <Screen top={<TrackerBar />} title="Overview" onRefresh={refresh} isRefreshing={isRefreshing}>
        <PeriodChips value={period} onChange={setPeriod} />

        <View className="gap-3 px-4 pt-4">
          <StatCard
            variant="hero"
            label="Balance"
            value={summary.data?.balance ?? 0}
            kind="neutral"
            caption={`Income minus spending ${period === "all" ? "across all time" : `in ${label}`}`}
            isLoading={summary.isLoading}
          />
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
          <View className="flex-row items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <IconTile icon={ArrowLeftRight} tone="transfer" />
            <View className="flex-1">
              <Text variant="label">Transferred</Text>
              <Text variant="caption">Own accounts, not counted</Text>
            </View>
            {summary.isLoading ? (
              <Skeleton className="h-4 w-16" />
            ) : (
              <Amount value={summary.data?.transferAmount ?? 0} kind="transfer" />
            )}
          </View>
        </View>

        <Text variant="heading" className="px-4 pt-7">
          Transactions
        </Text>
        {recent.isLoading ? (
          <LoadingRows />
        ) : recent.error ? (
          <ErrorState error={recent.error} onRetry={() => recent.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No transactions in this period"
            description="Add one with the plus button, or pick another period."
          />
        ) : (
          <>
            <DayList rows={rows} />
            {total > rows.length && (
              <View className="px-4 pt-4">
                <Button
                  variant="outline"
                  size="lg"
                  onPress={() => router.navigate("/transactions")}
                >
                  {`View all ${total} transactions`}
                </Button>
              </View>
            )}
          </>
        )}

        <View className="gap-4 px-4 pt-7">
          <Card>
            <CardHeader title="Where the money went" description="Top categories this period" />
            <View className="px-5 pb-5">
              {byCategory.isLoading ? (
                <View className="gap-3.5">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-5" />
                  ))}
                </View>
              ) : bars.length === 0 ? (
                <Text className="py-6 text-center text-sm text-muted-foreground">
                  No spending in this period.
                </Text>
              ) : (
                <SpendingBars bars={bars} />
              )}
            </View>
          </Card>

          <Card>
            <CardHeader
              title="Coming up"
              description="Recurring bookings in the next 14 days"
              action={
                <Button variant="outline" size="sm" onPress={() => router.push("/recurring")}>
                  All series
                </Button>
              }
            />
            {(upcoming.data ?? []).length === 0 ? (
              <Text className="px-5 pb-5 text-sm text-muted-foreground">
                Nothing due in the next two weeks.
              </Text>
            ) : (
              <View className="pb-2">
                {upcoming.data!.slice(0, 5).map((payment) => (
                  <View
                    key={`${payment.seriesId}-${payment.date}`}
                    className="flex-row items-center gap-3 border-t border-border px-5 py-3"
                  >
                    <MerchantAvatar
                      name={payment.merchant?.name ?? payment.description}
                      logoUrl={payment.merchant?.logoUrl}
                    />
                    <View className="flex-1">
                      <Text className="text-base font-medium" numberOfLines={1}>
                        {payment.description}
                      </Text>
                      <Text variant="caption">
                        {formatDue(payment.date, payment.daysUntil)} ·{" "}
                        {frequencyLabel(payment.frequency, payment.interval)}
                      </Text>
                    </View>
                    <Amount value={payment.amount} kind={payment.type} />
                  </View>
                ))}
              </View>
            )}
          </Card>
        </View>
      </Screen>
      <AddButton />
    </View>
  );
}
