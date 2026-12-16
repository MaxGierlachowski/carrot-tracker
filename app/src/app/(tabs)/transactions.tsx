import { Receipt, Search } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import type { ListType } from "@/lib/transactionQuery";

import { AddButton } from "~/components/AddButton";
import { DayList } from "~/components/DayList";
import { Screen } from "~/components/Screen";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { TrackerBar } from "~/components/TrackerBar";
import { Icon } from "~/components/ui/icon";
import { Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { useTransactionList } from "~/lib/queries";
import { useColors } from "~/lib/theme";
import { useDebounced } from "~/lib/useDebounced";

type TypeFilter = ListType | "all";

const typeOptions: { value: TypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "expense", label: "Expenses" },
  { value: "income", label: "Income" },
  { value: "transfer", label: "Transfers" },
];

/** Every transaction, newest first, with search and the web's type tabs. */
export default function Transactions() {
  const colors = useColors();
  const [type, setType] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const list = useTransactionList({
    type: type === "all" ? undefined : type,
    search: query || undefined,
  });
  const rows = list.data?.pages.flatMap((page) => page.data) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;

  return (
    <View className="flex-1">
      <Screen
        top={<TrackerBar />}
        title="Transactions"
        subtitle={list.data ? `${total} in total` : undefined}
        onRefresh={() => list.refetch()}
        isRefreshing={list.isRefetching && !list.isFetchingNextPage}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage();
        }}
      >
        <View className="gap-3 px-4">
          <View className="justify-center">
            <View className="absolute left-3 z-10">
              <Icon as={Search} color="muted-foreground" size={16} />
            </View>
            <Input
              value={search}
              onChangeText={setSearch}
              placeholder="Search description or merchant"
              accessibilityLabel="Search transactions"
              returnKeyType="search"
              className="pl-9"
            />
          </View>
          <Segmented label="Show" value={type} options={typeOptions} onChange={setType} />
        </View>

        {list.isLoading ? (
          <LoadingRows count={8} />
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={query ? "Nothing matches" : "No transactions yet"}
            description={query ? "Try another word." : "Add one with the plus button."}
          />
        ) : (
          <DayList rows={rows} />
        )}
        {list.isFetchingNextPage && (
          <ActivityIndicator className="py-6" color={colors["muted-foreground"]} />
        )}
      </Screen>
      <AddButton />
    </View>
  );
}
