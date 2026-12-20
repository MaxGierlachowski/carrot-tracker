import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import { errorMessage, withQuery } from "@/lib/api-client";
import { acceptCategories } from "@/lib/categoryActions";
import { formatDate } from "@/lib/format";
import type { SeriesMode } from "@/shared/schemas";
import type { Transaction } from "@/shared/types";

import { CategoryPicker } from "~/components/CategoryPicker";
import { ChipPicker } from "~/components/ChipPicker";
import { DateField } from "~/components/DateField";
import { ErrorState, LoadingRows } from "~/components/States";
import { SurpriseField } from "~/components/SurpriseField";
import { TransactionActions } from "~/components/TransactionActions";
import { Button } from "~/components/ui/button";
import { Field, Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { offerSimilar } from "~/lib/categoryOffer";
import { notify } from "~/lib/feedback";
import { useAccounts } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";

const scopeOptions: { value: SeriesMode; label: string }[] = [
  { value: "single", label: "This one" },
  { value: "future", label: "Future" },
  { value: "all", label: "All" },
];

/** Edit or delete one booking; for a series booking, choose how far the change reaches. */
export default function EditTransaction() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const transaction = useQuery({
    queryKey: ["transaction", id],
    queryFn: () => api.get<Transaction>(`/api/transactions/${id}`),
  });

  if (transaction.isLoading) return <LoadingRows count={4} />;
  if (transaction.error || !transaction.data) {
    return <ErrorState error={transaction.error} onRetry={() => transaction.refetch()} />;
  }
  return <EditForm transaction={transaction.data} />;
}

function EditForm({ transaction }: { transaction: Transaction }) {
  const { data: accounts = [] } = useAccounts();
  const [description, setDescription] = useState(transaction.description);
  const [amount, setAmount] = useState(toAmountInput(transaction.amount));
  const [category, setCategory] = useState(transaction.category);
  const [accountId, setAccountId] = useState(transaction.accountId ?? "");
  const [date, setDate] = useState(transaction.date);
  const [scope, setScope] = useState<SeriesMode>("single");
  const [surpriseUntil, setSurpriseUntil] = useState(transaction.surpriseUntil ?? "");
  // Only the buyer may make an expense a surprise, as on the web.
  const canSurprise = Boolean(transaction.isMine) && transaction.type === "expense";
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isSeries = Boolean(transaction.recurringId);

  const confirmCategory = async () => notify(await acceptCategories(api, [transaction.id]));

  const run = async (action: () => Promise<unknown>) => {
    setIsBusy(true);
    setError(null);
    try {
      await action();
      await invalidateMoney();
      router.back();
      if (category !== transaction.category) void offerSimilar(transaction.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsBusy(false);
    }
  };

  const save = () => {
    const value = parseAmountInput(amount);
    if (!Number.isFinite(value) || value <= 0)
      return setError("Enter an amount above zero, e.g. 42,90.");
    if (!description.trim()) return setError("Add a description.");
    run(() =>
      api.patch(
        withQuery(`/api/transactions/${transaction.id}`, { mode: isSeries ? scope : undefined }),
        {
          description: description.trim(),
          amount: value,
          category,
          accountId: accountId || null,
          // A date belongs to one occurrence, never to the whole series.
          ...(scope === "single" ? { date } : {}),
          ...(canSurprise && scope === "single" ? { surpriseUntil: surpriseUntil || null } : {}),
        },
      ),
    );
  };

  const remove = () =>
    Alert.alert(
      "Delete this transaction?",
      isSeries ? scopeOptions.find((o) => o.value === scope)?.label : undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () =>
            run(() =>
              api.delete(
                withQuery(`/api/transactions/${transaction.id}`, {
                  mode: isSeries ? scope : undefined,
                }),
              ),
            ),
        },
      ],
    );

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerClassName="gap-5 p-4 pb-10" keyboardShouldPersistTaps="handled">
        {transaction.isHidden && transaction.surpriseUntil && (
          <View className="rounded-md bg-muted p-3">
            <Text className="text-sm">
              Someone in this tracker keeps this booking a surprise until{" "}
              {formatDate(transaction.surpriseUntil, "long")}. Only they can change it until then.
            </Text>
          </View>
        )}
        {transaction.merchant && (
          <Text variant="caption">Merchant: {transaction.merchant.name}</Text>
        )}
        <Field label="Amount">
          <Input
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            accessibilityLabel="Amount in euros"
          />
        </Field>
        <Field label="Description">
          <Input
            value={description}
            onChangeText={setDescription}
            accessibilityLabel="Description"
          />
        </Field>
        {scope === "single" && (
          <Field label="Date">
            <DateField label="Date" value={date} onChange={setDate} />
          </Field>
        )}
        {accounts.length > 0 && (
          <Field label="Account">
            <ChipPicker
              label="Account"
              value={accountId}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              onChange={setAccountId}
            />
          </Field>
        )}
        <Field label="Category">
          <CategoryPicker type={transaction.type} value={category} onChange={setCategory} />
        </Field>
        {transaction.categoryStatus === "review" && category === transaction.category && (
          <View className="flex-row items-center gap-3 rounded-md bg-warning-surface p-3">
            <Text className="flex-1 text-sm">
              Needs review: the AI was not sure about this one.
            </Text>
            <Button size="sm" variant="outline" onPress={() => run(() => confirmCategory())}>
              Confirm category
            </Button>
          </View>
        )}
        {isSeries && (
          <Field label="Apply to" hint="This booking belongs to a recurring series.">
            <Segmented label="Apply to" value={scope} options={scopeOptions} onChange={setScope} />
          </Field>
        )}
        {transaction.remittance && (
          <Field label="Bank text">
            <Text selectable className="text-sm text-muted-foreground">
              {transaction.remittance}
            </Text>
          </Field>
        )}
        {canSurprise && scope === "single" && (
          <SurpriseField value={surpriseUntil} onChange={setSurpriseUntil} />
        )}
        {error && (
          <View accessibilityRole="alert" className="rounded-md bg-expense-soft p-3">
            <Text className="text-sm text-expense">{error}</Text>
          </View>
        )}
        <Button size="lg" onPress={save} isLoading={isBusy} disabled={transaction.isHidden}>
          Save changes
        </Button>
        <TransactionActions transaction={transaction} />
        <Button variant="destructive" icon={Trash2} onPress={remove} disabled={isBusy}>
          Delete
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
