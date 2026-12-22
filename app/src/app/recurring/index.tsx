import { frequencyLabel } from "@/lib/transactionDisplay";
import { type Message, msg, t, tn } from "@/lib/i18n";
import { formatPattern, formatDate, parseDateString, toDateString } from "@/lib/format";
import { useQuery } from "@tanstack/react-query";

import { router } from "expo-router";
import { Plus, Repeat } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { getCategoryLabel } from "@/lib/categories";
import { isSeriesActive, monthlyEquivalent, repeatLabel } from "@/lib/recurring/summary";
import type { RecurringSuggestion, RecurringTemplate, UpcomingPayment } from "@/shared/types";

import { Amount } from "~/components/Amount";
import { MerchantAvatar } from "~/components/MerchantAvatar";
import { Page } from "~/components/Page";
import { StatCard } from "~/components/StatCard";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { SuggestionCard } from "~/components/SuggestionCard";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { useRecurring, useUpcoming } from "~/lib/queries";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

type Status = "active" | "ended" | "all";

const statusOptions: { value: Status; label: Message }[] = [
  { value: "active", label: msg("Active") },
  { value: "ended", label: msg("Ended") },
  { value: "all", label: msg("All") },
];

const perMonth = (list: RecurringTemplate[]) =>
  list.reduce((sum, s) => sum + monthlyEquivalent(s), 0);

/** The web's Recurring page: totals, suggestions, the series by direction, what is due next. */
export default function Recurring() {
  const series = useRecurring();
  const upcoming = useUpcoming(30);
  const suggestions = useQuery({
    queryKey: ["recurring", "suggestions"],
    queryFn: () => api.get<RecurringSuggestion[]>("/api/recurring/suggestions"),
  });
  const [status, setStatus] = useState<Status>("active");
  const [query, setQuery] = useState("");
  const today = toDateString(new Date());

  if (series.isLoading) return <LoadingRows />;
  if (series.error) return <ErrorState error={series.error} onRetry={() => series.refetch()} />;

  const all = series.data ?? [];
  const active = all.filter((s) => isSeriesActive(s, today));
  const q = query.trim().toLowerCase();
  const visible = all.filter((s) => {
    const isActive = isSeriesActive(s, today);
    if ((status === "active" && !isActive) || (status === "ended" && isActive)) return false;
    return (
      !q ||
      s.description.toLowerCase().includes(q) ||
      getCategoryLabel(s.category).toLowerCase().includes(q)
    );
  });
  const soon = (upcoming.data ?? []).filter((u) => u.daysUntil <= 14 && u.type === "expense");

  const refresh = () => {
    series.refetch();
    upcoming.refetch();
    suggestions.refetch();
  };

  return (
    <Page onRefresh={refresh} isRefreshing={series.isRefetching}>
      <Button icon={Plus} onPress={() => router.push("/recurring/new")}>
        {t("New series")}
      </Button>

      <View className="flex-row gap-3">
        <StatCard
          className="flex-1"
          label={t("Fixed costs per month")}
          value={perMonth(active.filter((s) => s.type === "expense"))}
          kind="expense"
        />
        <StatCard
          className="flex-1"
          label={t("Income per month")}
          value={perMonth(active.filter((s) => s.type === "income"))}
          kind="income"
        />
      </View>
      <StatCard
        label={t("Next 14 days")}
        value={soon.reduce((sum, u) => sum + u.amount, 0)}
        kind="expense"
        caption={tn("{count} payment due", "{count} payments due", soon.length)}
      />

      {(suggestions.data ?? []).length > 0 && (
        <View className="gap-3">
          <Text variant="overline" accessibilityRole="header">
            {t("Found in your bookings")}
          </Text>
          {suggestions.data?.map((s) => (
            <SuggestionCard key={s.id} suggestion={s} />
          ))}
        </View>
      )}

      <View className="gap-3">
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder={t("Search series")}
          accessibilityLabel={t("Search series")}
        />
        <Segmented
          label={t("Status")}
          value={status}
          options={statusOptions}
          onChange={setStatus}
        />
      </View>

      {visible.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title={all.length ? t("No series match") : t("No recurring series yet")}
          description={
            all.length
              ? t("Try another search or filter.")
              : t("Add rent, subscriptions or salary once and every booking follows on its own.")
          }
        />
      ) : (
        (["expense", "income"] as const).map((type) => {
          const group = visible.filter((s) => s.type === type);
          if (group.length === 0) return null;
          return (
            <Card key={type} className="overflow-hidden">
              <CardHeader title={type === "expense" ? t("Expenses") : t("Income")} />
              {group.map((s) => (
                <SeriesRow key={s.id} series={s} today={today} />
              ))}
            </Card>
          );
        })
      )}

      <Card className="overflow-hidden">
        <CardHeader
          title={t("Coming up")}
          description={t("Expected in the next 30 days. They count once booked.")}
        />
        {(upcoming.data ?? []).length === 0 ? (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">
            {t("Nothing due in the next 30 days.")}
          </Text>
        ) : (
          upcoming.data?.map((p) => <UpcomingRow key={`${p.seriesId}-${p.date}`} payment={p} />)
        )}
      </Card>
    </Page>
  );
}

function SeriesRow({ series: s, today }: { series: RecurringTemplate; today: string }) {
  const describe = useDescribeCategory();
  const isActive = isSeriesActive(s, today);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push({ pathname: "/recurring/[id]", params: { id: s.id } })}
      className="min-h-16 flex-row items-center gap-3 border-t border-border px-4 py-2 active:bg-muted"
      style={isActive ? undefined : { opacity: 0.6 }}
    >
      <Text className="text-xl">{describe(s.category).emoji}</Text>
      <View className="flex-1">
        <Text className="text-base font-medium" numberOfLines={1}>
          {s.description}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {repeatLabel(s.frequency, s.interval)} ·{" "}
          {isActive
            ? t("since {date}", { date: formatDate(s.startDate) })
            : t("ended {date}", { date: formatDate(s.endDate) })}
        </Text>
      </View>
      <Amount value={s.amount} kind={s.type} />
    </Pressable>
  );
}

function when(p: UpcomingPayment) {
  if (p.daysUntil <= 0) return t("Today");
  if (p.daysUntil === 1) return t("Tomorrow");
  return formatPattern(parseDateString(p.date), "EEE d MMM");
}

function UpcomingRow({ payment: p }: { payment: UpcomingPayment }) {
  return (
    <View className="min-h-16 flex-row items-center gap-3 border-t border-border px-4 py-2">
      <MerchantAvatar name={p.merchant?.name ?? p.description} logoUrl={p.merchant?.logoUrl} />
      <View className="flex-1">
        <Text className="text-base font-medium" numberOfLines={1}>
          {p.description}
        </Text>
        <Text variant="caption">
          {when(p)} · {frequencyLabel(p.frequency, p.interval)}
        </Text>
      </View>
      <Amount value={p.amount} kind={p.type} />
    </View>
  );
}
