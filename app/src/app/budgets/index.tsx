import { t } from "@/lib/i18n";
import { router } from "expo-router";
import { PiggyBank, Plus } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { formatBudgetSpan } from "@/lib/budgets";
import {
  type BudgetFilter,
  budgetIcon,
  groupBudgets,
  isPastBudget,
  leftLabel,
  ruleLabel,
  spentLabel,
} from "@/lib/budgetView";
import type { BudgetSummary } from "@/shared/types";

import { BudgetForm } from "~/components/BudgetForm";
import { BudgetMeter } from "~/components/BudgetMeter";
import { Page } from "~/components/Page";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { useBudgets } from "~/lib/queries";
import { cn } from "~/lib/utils";

const open = (id: string) => router.push({ pathname: "/budgets/[id]", params: { id } });

/** The web's budgets grid with its All / Active / Past filter. */
export default function Budgets() {
  const { data = [], error, isLoading, refetch, isRefetching } = useBudgets();
  const [filter, setFilter] = useState<BudgetFilter>("all");
  const [isCreating, setIsCreating] = useState(false);

  if (isLoading) return <LoadingRows />;
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;

  const groups = groupBudgets(data);
  const filters = [
    { value: "all" as const, label: t("All {count}", { count: groups.all.length }) },
    { value: "active" as const, label: t("Active {count}", { count: groups.active.length }) },
    { value: "past" as const, label: t("Past {count}", { count: groups.past.length }) },
  ];

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      {isCreating ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">{t("New budget")}</Text>
          <BudgetForm
            onSaved={(budget) => {
              setIsCreating(false);
              open(budget.id);
            }}
            onCancel={() => setIsCreating(false)}
          />
        </Card>
      ) : (
        <Button icon={Plus} onPress={() => setIsCreating(true)}>
          {t("New budget")}
        </Button>
      )}

      {data.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title={t("No budgets yet")}
          description={t(
            "Set a limit, for example 500 € for Christmas gifts, and see what is left after every purchase.",
          )}
        />
      ) : (
        <>
          <Segmented
            label={t("Show budgets")}
            value={filter}
            options={filters}
            onChange={setFilter}
          />
          {groups[filter].map((summary) => (
            <BudgetCard key={summary.budget.id} summary={summary} />
          ))}
          <Text variant="caption">
            {t(
              "The line shows where you would be today if the budget were spent evenly. Amber from 80 %, red once it is used up.",
            )}
          </Text>
        </>
      )}
    </Page>
  );
}

function BudgetCard({ summary }: { summary: BudgetSummary }) {
  const { budget, status } = summary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${budget.title}, ${leftLabel(status)}`}
      onPress={() => open(budget.id)}
      className={cn(
        "gap-3 rounded-xl border border-border bg-card p-4 active:bg-muted",
        isPastBudget(status) && "opacity-75",
      )}
    >
      <View className="flex-row items-center gap-3">
        <View className="size-11 items-center justify-center rounded-lg bg-brand-soft">
          <Text className="text-[22px]">{budgetIcon(budget)}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-base font-semibold" numberOfLines={1}>
            {budget.title}
          </Text>
          <Text variant="caption" numberOfLines={1}>
            {formatBudgetSpan(budget, status)}
          </Text>
        </View>
      </View>
      <Text variant="caption">{ruleLabel(budget)}</Text>
      <BudgetMeter
        className="border-t border-border pt-3"
        status={status}
        spentLabel={spentLabel(budget, status)}
        leftLabel={leftLabel(status)}
      />
    </Pressable>
  );
}
