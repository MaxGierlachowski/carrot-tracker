import { router, Stack, useLocalSearchParams } from "expo-router";
import { Check, Pencil, Plus } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";

import { formatBudgetSpan } from "@/lib/budgets";
import {
  budgetIcon,
  budgetTotals,
  isBought,
  itemChoices,
  itemLine,
  itemSpent,
  leftLabel,
  ruleLabel,
  spentLabel,
} from "@/lib/budgetView";
import { formatCurrency } from "@/lib/format";
import { compactSubLine } from "@/lib/rowDisplay";
import type { BudgetItem, Transaction } from "@/shared/types";

import { BudgetForm } from "~/components/BudgetForm";
import { BudgetMeter } from "~/components/BudgetMeter";
import { GiftItemForm } from "~/components/GiftItemForm";
import { LinkBookings } from "~/components/LinkBookings";
import { Page } from "~/components/Page";
import { StatCard } from "~/components/StatCard";
import { ErrorState, LoadingRows } from "~/components/States";
import { TransactionItem } from "~/components/TransactionItem";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Icon } from "~/components/ui/icon";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useBudget } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";
import { useDescribeCategory } from "~/lib/useDescribeCategory";
import { cn } from "~/lib/utils";

/** The web's BudgetDetail: how much is used, the gift list and the bookings that count. */
export default function BudgetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, isLoading, refetch, isRefetching } = useBudget(id);
  const describe = useDescribeCategory();
  const [isEditing, setIsEditing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [openItem, setOpenItem] = useState<BudgetItem | "new" | null>(null);

  if (isLoading) return <LoadingRows />;
  if (error || !data) return <ErrorState error={error} onRetry={() => refetch()} />;

  const { budget, status, items, transactions } = data;
  const totals = budgetTotals(status, items, transactions);
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const editedItem = openItem === "new" || openItem === null ? undefined : openItem;

  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${budget.title}?`,
      message: "Its bookings are kept; the budget and its list are removed for everyone.",
      confirmLabel: "Delete budget",
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/budgets/${budget.id}`);
      invalidateMoney();
      notify(`${budget.title} deleted`);
      router.back();
    } catch (err) {
      notifyError(err);
    }
  };

  const takeOut = async (t: Transaction) => {
    const ok = await confirm({
      title: `Take ${t.description} out of the budget?`,
      message:
        "The booking itself is kept. It no longer counts here, even if its category matches.",
      confirmLabel: "Take out",
    });
    if (!ok) return;
    try {
      await api.delete(`/api/budgets/${budget.id}/transactions`, { transactionIds: [t.id] });
      invalidateMoney();
      notify("Taken out of the budget");
    } catch (err) {
      notifyError(err, "Could not take that out of the budget");
    }
  };

  const openRow = (t: Transaction) =>
    Alert.alert(t.description, undefined, [
      {
        text: "Open",
        onPress: () => router.push({ pathname: "/transaction/[id]", params: { id: t.id } }),
      },
      { text: "Take out of the budget", style: "destructive", onPress: () => void takeOut(t) },
      { text: "Cancel", style: "cancel" },
    ]);

  const perDay =
    totals.perDay !== null && totals.perDay > 0
      ? ` · ${formatCurrency(totals.perDay)} per day`
      : "";

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      <Stack.Screen options={{ title: budget.title }} />

      {isEditing ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">Edit budget</Text>
          <BudgetForm
            budget={budget}
            onSaved={() => setIsEditing(false)}
            onCancel={() => setIsEditing(false)}
          />
          <Button variant="ghost" onPress={remove}>
            Delete budget
          </Button>
        </Card>
      ) : (
        <Card className="gap-4 bg-brand-soft p-4">
          <View className="flex-row items-center gap-4">
            <View className="size-14 items-center justify-center rounded-xl bg-card">
              <Text className="text-[28px]">{budgetIcon(budget)}</Text>
            </View>
            <View className="flex-1">
              <Text variant="title" numberOfLines={2}>
                {budget.title}
              </Text>
              <Text variant="caption">
                {formatBudgetSpan(budget, status)} · {ruleLabel(budget)}
              </Text>
            </View>
          </View>
          <BudgetMeter
            size="lg"
            status={status}
            spentLabel={spentLabel(budget, status, true)}
            leftLabel={`${leftLabel(status, true)}${perDay}`}
          />
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              icon={Pencil}
              className="flex-1"
              onPress={() => setIsEditing(true)}
            >
              Edit budget
            </Button>
            <Button icon={Plus} className="flex-1" onPress={() => setIsLinking(true)}>
              Add to budget
            </Button>
          </View>
        </Card>
      )}

      <View className="flex-row flex-wrap gap-3">
        <StatCard
          className="min-w-[45%] flex-1"
          label="Budget"
          value={budget.amount}
          kind="neutral"
        />
        <StatCard
          className="min-w-[45%] flex-1"
          label="Spent"
          value={status.spent}
          kind="expense"
          caption={`${status.count} ${status.count === 1 ? "booking" : "bookings"}`}
        />
        <StatCard
          className="min-w-[45%] flex-1"
          label="Still planned"
          value={totals.stillPlanned}
          kind="neutral"
          caption={
            items.length
              ? `${totals.openCount} ${totals.openCount === 1 ? "item" : "items"} not bought yet`
              : "No gift list yet"
          }
        />
        <StatCard
          className="min-w-[45%] flex-1"
          label="Free after plan"
          value={Math.abs(totals.freeAfterPlan)}
          kind={totals.freeAfterPlan < 0 ? "expense" : "income"}
          caption={
            totals.freeAfterPlan < 0 ? "Over, once the plan is bought" : "Left minus still planned"
          }
        />
      </View>

      {isLinking && (
        <LinkBookings
          endpoint={`/api/budgets/${budget.id}/transactions`}
          startDate={status.windowStart}
          endDate={status.windowEnd}
          linked={transactions.map((t) => t.id)}
          onDone={() => setIsLinking(false)}
        />
      )}

      {openItem !== null ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">{editedItem ? "Edit item" : "Add to the list"}</Text>
          <GiftItemForm
            key={editedItem?.id ?? "new"}
            budgetId={budget.id}
            item={editedItem}
            choices={itemChoices(items, transactions, editedItem)}
            onDone={() => setOpenItem(null)}
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <CardHeader
            title="Gift list"
            description={
              items.length
                ? `Planned ${formatCurrency(totals.planned)} · bought ${totals.bought} of ${items.length}`
                : "Plan what you want to buy"
            }
            action={
              <Button variant="outline" size="sm" icon={Plus} onPress={() => setOpenItem("new")}>
                Add item
              </Button>
            }
          />
          {items.length === 0 ? (
            <Text className="px-5 pb-5 text-sm text-muted-foreground">
              Add who or what you are buying for, with a planned amount. Tick items off by linking
              the booking that paid for them.
            </Text>
          ) : (
            <View className="border-t border-border">
              {items.map((item) => (
                <GiftRow
                  key={item.id}
                  item={item}
                  spent={itemSpent(item, byId)}
                  onPress={() => setOpenItem(item)}
                />
              ))}
              {totals.offList > 0 && (
                <View className="flex-row items-center gap-3 border-t border-border px-4 py-3">
                  <View className="size-5" />
                  <View className="flex-1">
                    <Text className="text-sm">Not on the list</Text>
                    <Text variant="caption">Other counted bookings</Text>
                  </View>
                  <Text className="text-sm">{formatCurrency(totals.offList)}</Text>
                </View>
              )}
            </View>
          )}
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader title="Counted bookings" description="Newest first" />
        {transactions.length === 0 ? (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">
            Nothing counted yet. Bookings in the chosen categories appear here on their own, others
            can be added.
          </Text>
        ) : (
          <View className="border-t border-border">
            {transactions.map((row) => (
              <TransactionItem
                key={row.id}
                row={row}
                sub={compactSubLine(row, describe)}
                onPress={() => openRow(row)}
              />
            ))}
          </View>
        )}
      </Card>
    </Page>
  );
}

interface GiftRowProps {
  item: BudgetItem;
  spent: number;
  onPress: () => void;
}

function GiftRow({ item, spent, onPress }: GiftRowProps) {
  const isDone = isBought(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${isDone ? "bought" : "not bought yet"}`}
      disabled={item.isHidden}
      onPress={onPress}
      className="min-h-14 flex-row items-center gap-3 border-t border-border px-4 py-3 first:border-t-0 active:bg-muted"
    >
      <View
        className={cn(
          "size-5 items-center justify-center rounded-full border-[1.5px]",
          isDone ? "border-income bg-income" : "border-input",
        )}
      >
        {isDone && <Icon as={Check} size={12} color="white" />}
      </View>
      <View className="flex-1">
        <Text className="text-sm font-medium" numberOfLines={1}>
          {item.title}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {itemLine(item)}
        </Text>
      </View>
      <View className="items-end">
        <Text className={cn("text-sm", !spent && "text-muted-foreground")}>
          {formatCurrency(spent)}
        </Text>
        <Text variant="caption">of {formatCurrency(item.plannedAmount)}</Text>
      </View>
    </Pressable>
  );
}
