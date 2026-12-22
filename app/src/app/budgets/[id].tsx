import { t, tn } from "@/lib/i18n";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Check, Pencil, Plus } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";

import { formatBudgetSpan } from "@/lib/budgets";
import {
  budgetIcon,
  budgetTotals,
  countedPart,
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
import { BudgetItemForm } from "~/components/BudgetItemForm";
import { BudgetMeter } from "~/components/BudgetMeter";
import { CountPartForm } from "~/components/CountPartForm";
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

/** The web's BudgetDetail: how much is used, the item list and the bookings that count. */
export default function BudgetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, isLoading, refetch, isRefetching } = useBudget(id);
  const describe = useDescribeCategory();
  const [isEditing, setIsEditing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [openItem, setOpenItem] = useState<BudgetItem | "new" | null>(null);
  const [splitting, setSplitting] = useState<Transaction | null>(null);

  if (isLoading) return <LoadingRows />;
  if (error || !data) return <ErrorState error={error} onRetry={() => refetch()} />;

  const { budget, status, items, transactions } = data;
  const totals = budgetTotals(status, items, transactions, budget.amounts);
  const byId = new Map(transactions.map((tx) => [tx.id, tx]));
  const editedItem = openItem === "new" || openItem === null ? undefined : openItem;

  const remove = async () => {
    const ok = await confirm({
      title: t("Delete {title}?", { title: budget.title }),
      message: t("Its bookings are kept; the budget and its list are removed for everyone."),
      confirmLabel: t("Delete budget"),
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/budgets/${budget.id}`);
      invalidateMoney();
      notify(t("{title} deleted", { title: budget.title }));
      router.back();
    } catch (err) {
      notifyError(err);
    }
  };

  const takeOut = async (tx: Transaction) => {
    const ok = await confirm({
      title: t("Take {description} out of the budget?", { description: tx.description }),
      message: t(
        "The booking itself is kept. It no longer counts here, even if its category matches.",
      ),
      confirmLabel: t("Take out"),
    });
    if (!ok) return;
    try {
      await api.delete(`/api/budgets/${budget.id}/transactions`, { transactionIds: [tx.id] });
      invalidateMoney();
      notify(t("Taken out of the budget"));
    } catch (err) {
      notifyError(err, t("Could not take that out of the budget"));
    }
  };

  const openRow = (tx: Transaction) =>
    Alert.alert(tx.description, undefined, [
      {
        text: t("Open"),
        onPress: () => router.push({ pathname: "/transaction/[id]", params: { id: tx.id } }),
      },
      { text: t("Count only part of it"), onPress: () => setSplitting(tx) },
      { text: t("Take out of the budget"), style: "destructive", onPress: () => void takeOut(tx) },
      { text: t("Cancel"), style: "cancel" },
    ]);

  const perDay =
    totals.perDay !== null && totals.perDay > 0
      ? t("{amount} per day", { amount: formatCurrency(totals.perDay) })
      : null;

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      <Stack.Screen options={{ title: budget.title }} />

      {isEditing ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">{t("Edit budget")}</Text>
          <BudgetForm
            budget={budget}
            onSaved={() => setIsEditing(false)}
            onCancel={() => setIsEditing(false)}
          />
          <Button variant="ghost" onPress={remove}>
            {t("Delete budget")}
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
            leftLabel={perDay ? `${leftLabel(status, true)} · ${perDay}` : leftLabel(status, true)}
          />
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              icon={Pencil}
              className="flex-1"
              onPress={() => setIsEditing(true)}
            >
              {t("Edit budget")}
            </Button>
            <Button icon={Plus} className="flex-1" onPress={() => setIsLinking(true)}>
              {t("Add to budget")}
            </Button>
          </View>
        </Card>
      )}

      <View className="flex-row flex-wrap gap-3">
        <StatCard
          className="min-w-[45%] flex-1"
          label={t("Budget")}
          value={budget.amount}
          kind="neutral"
        />
        <StatCard
          className="min-w-[45%] flex-1"
          label={t("Spent")}
          value={status.spent}
          kind="expense"
          caption={tn("{count} booking", "{count} bookings", status.count)}
        />
        {budget.itemsEnabled ? (
          <>
            <StatCard
              className="min-w-[45%] flex-1"
              label={t("Still planned")}
              value={totals.stillPlanned}
              kind="neutral"
              caption={
                items.length
                  ? tn(
                      "{count} item not bought yet",
                      "{count} items not bought yet",
                      totals.openCount,
                    )
                  : t("No items yet")
              }
            />
            <StatCard
              className="min-w-[45%] flex-1"
              label={t("Free after plan")}
              value={Math.abs(totals.freeAfterPlan)}
              kind={totals.freeAfterPlan < 0 ? "expense" : "income"}
              caption={
                totals.freeAfterPlan < 0
                  ? t("Over, once the plan is bought")
                  : t("Left minus still planned")
              }
            />
          </>
        ) : (
          <>
            <StatCard
              className="min-w-[45%] flex-1"
              label={t("Money back")}
              value={totals.moneyBack}
              kind="income"
              caption={t("Taken off what was spent")}
            />
            <StatCard
              className="min-w-[45%] flex-1"
              label={status.left < 0 ? t("Over") : t("Left")}
              value={Math.abs(status.left)}
              kind={status.left < 0 ? "expense" : "income"}
              caption={perDay ?? undefined}
            />
          </>
        )}
      </View>

      {isLinking && (
        <LinkBookings
          endpoint={`/api/budgets/${budget.id}/transactions`}
          startDate={status.windowStart}
          endDate={status.windowEnd}
          linked={transactions.map((tx) => tx.id)}
          onDone={() => setIsLinking(false)}
        />
      )}

      {splitting && (
        <Card className="gap-4 p-4">
          <Text variant="heading">{t("Count only part of it")}</Text>
          <CountPartForm
            key={splitting.id}
            budget={budget}
            transaction={splitting}
            onDone={() => setSplitting(null)}
          />
        </Card>
      )}

      {!budget.itemsEnabled ? null : openItem !== null ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">{editedItem ? t("Edit item") : t("Add to the list")}</Text>
          <BudgetItemForm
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
            title={t("Items")}
            description={
              items.length
                ? t("Planned {amount} · bought {bought} of {count}", {
                    amount: formatCurrency(totals.planned),
                    bought: totals.bought,
                    count: items.length,
                  })
                : t("Plan what you want to buy")
            }
            action={
              <Button variant="outline" size="sm" icon={Plus} onPress={() => setOpenItem("new")}>
                {t("Add item")}
              </Button>
            }
          />
          {items.length === 0 ? (
            <Text className="px-5 pb-5 text-sm text-muted-foreground">
              {t(
                "Add who or what you are buying for, with a planned amount. Tick items off by linking the booking that paid for them.",
              )}
            </Text>
          ) : (
            <View className="border-t border-border">
              {items.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  spent={itemSpent(item, byId, budget.amounts)}
                  onPress={() => setOpenItem(item)}
                />
              ))}
              {totals.offList > 0 && (
                <View className="flex-row items-center gap-3 border-t border-border px-4 py-3">
                  <View className="size-5" />
                  <View className="flex-1">
                    <Text className="text-sm">{t("Not on the list")}</Text>
                    <Text variant="caption">{t("Other counted bookings")}</Text>
                  </View>
                  <Text className="text-sm">{formatCurrency(totals.offList)}</Text>
                </View>
              )}
            </View>
          )}
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader
          title={t("Counted bookings")}
          description={t("Newest first. Money you got back is taken off.")}
        />
        {transactions.length === 0 ? (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">
            {t(
              "Nothing counted yet. Bookings in the chosen categories appear here on their own. Others can be added, and so can money you got back, like friends paying their share.",
            )}
          </Text>
        ) : (
          <View className="border-t border-border">
            {transactions.map((row) => {
              const { amount, ofTotal } = countedPart(budget, row);
              return (
                <TransactionItem
                  key={row.id}
                  row={{ ...row, amount }}
                  sub={row.type === "income" ? t("Money back") : compactSubLine(row, describe)}
                  amountCaption={ofTotal}
                  onPress={() => openRow(row)}
                />
              );
            })}
          </View>
        )}
      </Card>
    </Page>
  );
}

interface ItemRowProps {
  item: BudgetItem;
  spent: number;
  onPress: () => void;
}

function ItemRow({ item, spent, onPress }: ItemRowProps) {
  const isDone = isBought(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${isDone ? t("bought") : t("not bought yet")}`}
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
        <Text variant="caption">
          {t("of {amount}", { amount: formatCurrency(item.plannedAmount) })}
        </Text>
      </View>
    </Pressable>
  );
}
