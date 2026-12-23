import { type Message, msg, t } from "@/lib/i18n";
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
import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { remindBudgets } from "~/lib/budgetReminders";
import { useAccounts } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";

const typeOptions: { value: TransactionType; label: Message }[] = [
  { value: "expense", label: msg("Expense") },
  { value: "income", label: msg("Income") },
];

const frequencyOptions: { value: Frequency; label: Message }[] = [
  { value: "weekly", label: msg("Weekly") },
  { value: "monthly", label: msg("Monthly") },
  { value: "yearly", label: msg("Yearly") },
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
      track("transaction_added", { source: "manual" });
      await invalidateMoney();
      router.back();
      if (saved) void remindBudgets(saved.id);
    } catch (err) {
      setError(
        errorMessage(
          err,
          type === "expense" ? t("Could not save the expense") : t("Could not save the income"),
        ),
      );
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
        <Segmented label={t("Type")} value={type} options={typeOptions} onChange={changeType} />

        <Field label={t("Amount")}>
          <View className="justify-center">
            <Input
              value={draft.amount}
              onChangeText={set("amount")}
              placeholder="0,00"
              keyboardType="decimal-pad"
              accessibilityLabel={t("Amount in euros")}
              className="h-14 pr-10 text-2xl"
              autoFocus
            />
            <Text className="absolute right-4 text-2xl text-muted-foreground">€</Text>
          </View>
        </Field>

        <Field label={t("Description")} hint={t("Shown in lists and used to find the merchant.")}>
          <Input
            value={draft.description}
            onChangeText={set("description")}
            accessibilityLabel={t("Description")}
            placeholder={t("e.g. REWE Markt")}
            autoCapitalize="sentences"
          />
        </Field>

        <Field label={t("Date")}>
          <DateField label={t("Date")} value={draft.date} onChange={set("date")} />
        </Field>

        {accounts.length > 0 && (
          <Field label={t("Account")}>
            <ChipPicker
              label={t("Account")}
              value={draft.accountId}
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              onChange={set("accountId")}
            />
          </Field>
        )}

        <Field
          label={t("Category")}
          hint={t("Leave it on automatic to have one picked after saving.")}
        >
          <CategoryPicker
            type={type}
            value={draft.category}
            leading={[{ value: "", label: t("Pick automatically"), emoji: "✨" }]}
            onChange={set("category")}
          />
        </Field>

        <View className="gap-4 border-t border-border pt-5">
          <View className="flex-row items-center gap-4">
            <View className="flex-1">
              <Text variant="label">{t("Repeats")}</Text>
              <Text variant="caption">
                {t("Creates a recurring series and books future dates.")}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t("Repeats")}
              value={draft.isRecurring}
              onValueChange={set("isRecurring")}
            />
          </View>
          {draft.isRecurring && (
            <>
              <Segmented
                label={t("Frequency")}
                value={draft.frequency}
                options={frequencyOptions}
                onChange={set("frequency")}
              />
              <Field label={t("Every")} hint={t("2 with weekly is every other week.")}>
                <Input
                  value={draft.interval}
                  onChangeText={set("interval")}
                  accessibilityLabel={t("Repeat every")}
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
          {draft.isRecurring
            ? t("Save series")
            : type === "expense"
              ? t("Save expense")
              : t("Save income")}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
