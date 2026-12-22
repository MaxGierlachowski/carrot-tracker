import { type Message, msg, t } from "@/lib/i18n";
import { ListChecks, Receipt, Search, X } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import type { ListType, TransactionRow } from "@/lib/transactionQuery";

import { AddButton } from "~/components/AddButton";
import { DayList } from "~/components/DayList";
import { FilterBar } from "~/components/FilterBar";
import { ReviewBar } from "~/components/ReviewBar";
import { Screen } from "~/components/Screen";
import { SelectionBar } from "~/components/SelectionBar";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { TrackerBar } from "~/components/TrackerBar";
import { Button } from "~/components/ui/button";
import { Icon } from "~/components/ui/icon";
import { Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { useFilters } from "~/lib/filters";
import { useTransactionList } from "~/lib/queries";
import { useColors } from "~/lib/theme";
import { useDebounced } from "~/lib/useDebounced";

type TypeFilter = ListType | "all";

const typeOptions: { value: TypeFilter; label: Message }[] = [
  { value: "all", label: msg("All") },
  { value: "expense", label: msg("Expenses") },
  { value: "income", label: msg("Income") },
  { value: "transfer", label: msg("Transfers") },
];

/** Every transaction, newest first, with search and the web's type tabs. */
export default function Transactions() {
  const colors = useColors();
  const [type, setType] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");
  const [isReviewOnly, setIsReviewOnly] = useState(false);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const toggle = (row: TransactionRow) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(row.id)) next.delete(row.id);
      else next.add(row.id);
      return next;
    });
  const filters = useFilters();
  const query = useDebounced(search.trim());
  const list = useTransactionList({
    ...filters,
    type: type === "all" ? undefined : type,
    search: query || undefined,
    categoryStatus: isReviewOnly ? "review" : undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.data) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;

  return (
    <View className="flex-1">
      <Screen
        top={<TrackerBar />}
        title={t("Transactions")}
        subtitle={list.data ? t("{total} in total", { total }) : undefined}
        onRefresh={() => list.refetch()}
        isRefreshing={list.isRefetching && !list.isFetchingNextPage}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage();
        }}
      >
        <FilterBar />
        <View className="gap-3 px-4 pt-3">
          <View className="justify-center">
            <View className="absolute left-3 z-10">
              <Icon as={Search} color="muted-foreground" size={16} />
            </View>
            <Input
              value={search}
              onChangeText={setSearch}
              placeholder={t("Search description or merchant")}
              accessibilityLabel={t("Search transactions")}
              returnKeyType="search"
              className="pl-9"
            />
          </View>
          <Segmented label={t("Show")} value={type} options={typeOptions} onChange={setType} />
          <ReviewBar isActive={isReviewOnly} onToggle={() => setIsReviewOnly(!isReviewOnly)} />
          {rows.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              icon={selected ? X : ListChecks}
              className="self-end"
              onPress={() => setSelected(selected ? null : new Set())}
            >
              {selected ? t("Done") : t("Select")}
            </Button>
          )}
        </View>

        {list.isLoading ? (
          <LoadingRows count={8} />
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={
              query || isReviewOnly ? t("Nothing matches") : t("No transactions in this period")
            }
            description={
              query
                ? t("Try another word.")
                : t("Pick another period or add one with the plus button.")
            }
          />
        ) : (
          <DayList
            rows={rows}
            selected={selected ?? undefined}
            onToggle={selected ? toggle : undefined}
          />
        )}
        {list.isFetchingNextPage && (
          <ActivityIndicator className="py-6" color={colors["muted-foreground"]} />
        )}
      </Screen>
      {selected ? (
        <SelectionBar ids={[...selected]} onDone={() => setSelected(null)} />
      ) : (
        <AddButton />
      )}
    </View>
  );
}
