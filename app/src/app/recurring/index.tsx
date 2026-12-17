import { router } from "expo-router";
import { Repeat } from "lucide-react-native";
import { Pressable, ScrollView, View } from "react-native";

import { frequencyLabel } from "@/lib/transactionDisplay";
import { formatDate } from "@/lib/format";

import { Amount } from "~/components/Amount";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { Text } from "~/components/ui/text";
import { useRecurring } from "~/lib/queries";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

/** Every recurring series of the tracker, active ones first. */
export default function Recurring() {
  const series = useRecurring();
  const describe = useDescribeCategory();
  const today = new Date().toISOString().slice(0, 10);

  if (series.isLoading) return <LoadingRows />;
  if (series.error) return <ErrorState error={series.error} onRetry={() => series.refetch()} />;
  const all = series.data ?? [];
  if (all.length === 0) {
    return (
      <EmptyState
        icon={Repeat}
        title="No recurring series yet"
        description="Turn on Repeats when adding a transaction to start one."
      />
    );
  }
  const isEnded = (endDate: string | null) => Boolean(endDate && endDate < today);
  const sorted = [...all].sort((a, b) => Number(isEnded(a.endDate)) - Number(isEnded(b.endDate)));

  return (
    <ScrollView className="bg-background" contentContainerClassName="pb-10">
      <View className="border-t border-border">
        {sorted.map((item) => {
          const category = describe(item.category);
          const ended = isEnded(item.endDate);
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/recurring/[id]", params: { id: item.id } })}
              className="min-h-16 flex-row items-center gap-3 border-b border-border bg-card px-4 py-2 active:bg-muted"
              style={ended ? { opacity: 0.6 } : undefined}
            >
              <Text className="text-xl">{category.emoji}</Text>
              <View className="flex-1">
                <Text className="text-base font-medium" numberOfLines={1}>
                  {item.description}
                </Text>
                <Text variant="caption" numberOfLines={1}>
                  {frequencyLabel(item.frequency, item.interval)} ·{" "}
                  {ended
                    ? `ended ${formatDate(item.endDate)}`
                    : `since ${formatDate(item.startDate)}`}
                </Text>
              </View>
              <Amount value={item.amount} kind={item.type} />
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
