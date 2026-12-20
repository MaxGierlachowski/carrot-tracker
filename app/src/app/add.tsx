import { router } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { draftProblem, saveDraft, useTransactionDraft } from "@/lib/transactionDraft";
import type { Frequency, TransactionType } from "@/shared/types";

import { CategoryPicker } from "~/components/CategoryPicker";
import { ChipPicker } from "~/components/ChipPicker";
import { DateField } from "~/components/DateField";
import { Button } from "~/components/ui/button";
import { Field, Input } from "~/components/ui/input";
import { Segmented } from "~/components/ui/segmented";
import { Switch } from "~/components/ui/switch";
import { Text } from "~/components/ui/text";
import { SurpriseField } from "~/components/SurpriseField";
import { api } from "~/lib/api";
import { remindBudgets } from "~/lib/budgetReminders";
import { useAccounts } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";

const typeOptions: { value: TransactionType; label: string }[] = [
  { value: "expense", label: "Expense" },
  { value: "income", label: "Income" },
];

const frequencyOptions: { value: Frequency; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

/** The web's Add transaction form, with the same draft, checks and save. */
export default function Add() {
  const [type, setType] = useState<TransactionType>("expense");
  const { draft, set } = useTransactionDraft();
  const { data: accounts = [] } = useAccounts();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A new booking goes to the first account unless the user picks another, as on the web.
  useEffect(() => {
    if (!draft.accountId && accounts[0]) set("accountId")(accounts[0].id);
  }, [accounts, draft.accountId, set]);

  const changeType = (next: TransactionType) => {
    setType(next);
    set("category")("");
  };

  const save = async () => {
    const problem = draftProblem(draft, accounts.length > 0);
    if (problem) return setError(problem);
    setIsSaving(true);
    setError(null);
    try {
      const saved = await saveDraft(api, type, draft);
      await invalidateMoney();
      router.back();
      if (saved) void remindBudgets(saved.id);
    } catch (err) {
      setError(errorMessage(err, `Could not save the ${type}`));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-background"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerClassName="gap-5 p-4 pb-10" keyboardShouldPersistTaps="handled">
        <Segmented label="Type" value={type} options={typeOptions} onChange={changeType} />

        <Field label="Amount">
          <View className="justify-center">
            <Input
              value={draft.amount}
              onChangeText={set("amount")}
              placeholder="0,00"
              keyboardType="decimal-pad"
              accessibilityLabel="Amount in euros"
              className="h-14 pr-10 text-2xl"
              autoFocus
            />
            <Text className="absolute right-4 text-2xl text-muted-foreground">€</Text>
          </View>
        </Field>

        <Field label="Description" hint="Shown in lists and used to find the merchant.">
          <Input
            value={draft.description}
            onChangeText={set("description")}
            accessibilityLabel="Description"
            placeholder="e.g. REWE Markt"
            autoCapitalize="sentences"
          />
        </Field>

        <Field label="Date">
          <DateField label="Date" value={draft.date} onChange={set("date")} />
        </Field>

        {accounts.length > 0 && (
          <Field label="Account">
            <ChipPicker
              label="Account"
              value={draft.accountId}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              onChange={set("accountId")}
            />
          </Field>
        )}

        <Field label="Category" hint="Leave it on automatic to have one picked after saving.">
          <CategoryPicker
            type={type}
            value={draft.category}
            leading={[{ value: "", label: "Pick automatically", emoji: "✨" }]}
            onChange={set("category")}
          />
        </Field>

        <View className="gap-4 border-t border-border pt-5">
          <View className="flex-row items-center gap-4">
            <View className="flex-1">
              <Text variant="label">Repeats</Text>
              <Text variant="caption">Creates a recurring series and books future dates.</Text>
            </View>
            <Switch
              accessibilityLabel="Repeats"
              value={draft.isRecurring}
              onValueChange={set("isRecurring")}
            />
          </View>
          {draft.isRecurring && (
            <>
              <Segmented
                label="Frequency"
                value={draft.frequency}
                options={frequencyOptions}
                onChange={set("frequency")}
              />
              <Field label="Every" hint="2 with weekly is every other week.">
                <Input
                  value={draft.interval}
                  onChangeText={set("interval")}
                  accessibilityLabel="Repeat every"
                  keyboardType="number-pad"
                />
              </Field>
            </>
          )}
        </View>

        {type === "expense" && !draft.isRecurring && (
          <SurpriseField value={draft.surpriseUntil} onChange={set("surpriseUntil")} />
        )}

        {error && (
          <View accessibilityRole="alert" className="rounded-md bg-expense-soft p-3">
            <Text className="text-sm text-expense">{error}</Text>
          </View>
        )}

        <Button size="lg" onPress={save} isLoading={isSaving}>
          {draft.isRecurring ? "Save series" : type === "expense" ? "Save expense" : "Save income"}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
