import { t } from "@/lib/i18n";
import { useState } from "react";
import { View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { budgetBody, budgetDraftOf, periodOptions, toggled, warnOptions } from "@/lib/budgetView";
import type { Budget } from "@/shared/types";

import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { notify } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useCategories } from "~/lib/queries";

import { DateField } from "./DateField";
import { SwitchRow } from "./SwitchRow";
import { Button } from "./ui/button";
import { Chip } from "./ui/chip";
import { Field, Input } from "./ui/input";
import { Segmented } from "./ui/segmented";
import { Text } from "./ui/text";

interface BudgetFormProps {
  /** Edits this budget; without it the form creates one. */
  budget?: Budget;
  onSaved: (budget: Budget) => void;
  onCancel: () => void;
}

/** The web's BudgetFormDialog: name, amount, period, what counts and the reminders. */
export function BudgetForm({ budget, onSaved, onCancel }: BudgetFormProps) {
  const [draft, setDraft] = useState(() => budgetDraftOf(budget));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const { data: categories = [] } = useCategories("expense");
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));

  const save = async () => {
    const { body, error: problem } = budgetBody(draft);
    if (!body) return setError(problem);
    setIsSaving(true);
    setError(null);
    try {
      const saved = budget
        ? await api.patch<Budget>(`/api/budgets/${budget.id}`, body)
        : await api.post<Budget>("/api/budgets", body);
      if (!budget) track("budget_created");
      invalidateMoney();
      notify(budget ? t("Budget saved") : t("{title} created", { title: saved.title }));
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err, t("Could not save the budget")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View className="gap-4">
      {error && <Text className="text-sm text-expense">{error}</Text>}
      <View className="flex-row gap-3">
        <Field label={t("Icon")} className="w-20">
          <Input
            value={draft.emoji}
            maxLength={4}
            onChangeText={(emoji) => set({ emoji })}
            placeholder="🎁"
            className="text-center"
          />
        </Field>
        <Field label={t("Name")} className="flex-1">
          <Input
            value={draft.title}
            onChangeText={(title) => set({ title })}
            placeholder={t("e.g. Christmas gifts 2027")}
          />
        </Field>
      </View>
      <Field label={t("Budget")}>
        <Input
          value={draft.amount}
          onChangeText={(amount) => set({ amount })}
          keyboardType="decimal-pad"
          placeholder="500,00 €"
        />
      </Field>
      <Field label={t("Period")}>
        <Segmented
          label={t("Period")}
          value={draft.period}
          options={periodOptions}
          onChange={(period) => set({ period })}
        />
      </Field>
      {draft.period === "range" && (
        <View className="flex-row gap-3">
          <Field label={t("From")} className="flex-1">
            <DateField
              label={t("From")}
              value={draft.startDate}
              onChange={(startDate) => set({ startDate })}
            />
          </Field>
          <Field label={t("To")} className="flex-1">
            <DateField
              label={t("To")}
              value={draft.endDate}
              onChange={(endDate) => set({ endDate })}
            />
          </Field>
        </View>
      )}

      <Field
        label={t("What counts")}
        hint={t(
          "Every expense in these categories and dates counts automatically. You can add other bookings by hand.",
        )}
      >
        <View className="flex-row flex-wrap gap-2">
          {categories.map((c) => (
            <Chip
              key={c.id}
              label={c.name.charAt(0).toUpperCase() + c.name.slice(1)}
              emoji={c.emoji ?? undefined}
              isSelected={draft.categories.includes(c.name)}
              onPress={() => set({ categories: toggled(draft.categories, c.name) })}
            />
          ))}
        </View>
      </Field>
      <SwitchRow
        label={t("Suggest matching bookings")}
        hint={t(
          "When a booking from a shop already in the budget comes in, we ask instead of guessing.",
        )}
        value={draft.askOnMatch}
        onChange={(askOnMatch) => set({ askOnMatch })}
      />
      <SwitchRow
        label={t("Item list")}
        hint={t("Plan what you want to buy with an amount each, like gifts per person.")}
        value={draft.itemsEnabled}
        onChange={(itemsEnabled) => set({ itemsEnabled })}
      />

      <Text variant="overline" className="border-t border-border pt-4">
        {t("Reminders")}
      </Text>
      <SwitchRow
        label={t("After every booking")}
        hint={t('For example "88 € of 500 € left, 14 days to go"')}
        value={draft.notifyEach}
        onChange={(notifyEach) => set({ notifyEach })}
      />
      <Field label={t("Warn at")} hint={t("Turns amber from this share")}>
        <Segmented
          label={t("Warn at")}
          value={draft.warnAt}
          options={warnOptions.map((value) => ({ value, label: `${value} %` }))}
          onChange={(warnAt) => set({ warnAt })}
        />
      </Field>

      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onCancel} disabled={isSaving}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" onPress={save} isLoading={isSaving}>
          {budget ? t("Save changes") : t("Create budget")}
        </Button>
      </View>
    </View>
  );
}
