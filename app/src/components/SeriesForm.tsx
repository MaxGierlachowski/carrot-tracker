import { type Message, msg, t } from "@/lib/i18n";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { draftToBody, type SeriesDraft, validateDraft } from "@/lib/recurring/draft";
import { parseRepeatKey, repeatKey, repeatLabel, repeatPresets } from "@/lib/recurring/summary";
import type { TransactionType, WeekendRoll } from "@/shared/types";

import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { notify } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useAccounts } from "~/lib/queries";

import { CategoryPicker } from "./CategoryPicker";
import { ChipPicker } from "./ChipPicker";
import { DateField } from "./DateField";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Field, Input } from "./ui/input";
import { Segmented } from "./ui/segmented";
import { Switch } from "./ui/switch";
import { Text } from "./ui/text";

const NONE = "none";

const typeOptions: { value: TransactionType; label: Message }[] = [
  { value: "expense", label: msg("Expense") },
  { value: "income", label: msg("Income") },
];

const weekendOptions: { value: WeekendRoll; label: Message }[] = [
  { value: "none", label: msg("Keep the date") },
  { value: "preceding", label: msg("Friday before") },
  { value: "following", label: msg("Monday after") },
];

/** The web's SeriesFormDialog: create a series or edit every field of one. */
export function SeriesForm({ initial }: { initial: SeriesDraft }) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasMatching, setHasMatching] = useState(
    initial.weekendRoll !== "none" ||
      initial.toleranceDays !== "" ||
      initial.amountTolerance !== "",
  );
  const { data: accounts = [] } = useAccounts();
  const set = (patch: Partial<SeriesDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const isEdit = Boolean(draft.id);

  const current = repeatKey(draft.frequency, draft.interval);
  const repeats = repeatPresets.some((p) => repeatKey(p.frequency, p.interval) === current)
    ? repeatPresets
    : [...repeatPresets, { frequency: draft.frequency, interval: draft.interval }];
  const usesDay = draft.frequency === "monthly" || draft.frequency === "yearly";

  const save = async () => {
    const problem = validateDraft(draft);
    if (problem) return setError(problem);
    setIsSaving(true);
    setError(null);
    try {
      const { type, ...body } = draftToBody(draft);
      if (draft.id) await api.put(`/api/recurring/${draft.id}`, body);
      else {
        await api.post("/api/recurring", { type, ...body });
        track("recurring_created", { source: "new" });
      }
      notify(
        isEdit
          ? t("Series saved")
          : t("{description} is now a series", { description: body.description }),
      );
      // The server rewrites the bookings a series produced, so the money views refresh too.
      await invalidateMoney();
      router.back();
    } catch (err) {
      setError(errorMessage(err, t("Could not save the series")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="gap-4 p-4">
      <Text variant="caption">
        {isEdit
          ? t("Changes also apply to the bookings this series already created.")
          : t("Bookings are created from this series on their due dates.")}
      </Text>
      {!isEdit && (
        <Segmented
          label={t("Type")}
          value={draft.type}
          options={typeOptions}
          // Categories differ per direction, so a switch clears the pick.
          onChange={(type) => set({ type, category: "" })}
        />
      )}
      <Field label={t("Name")}>
        <Input
          value={draft.description}
          onChangeText={(description) => set({ description })}
          placeholder={t("e.g. Netflix or Rent")}
          accessibilityLabel={t("Name")}
        />
      </Field>
      <Field label={t("Amount (€)")}>
        <Input
          value={draft.amount}
          onChangeText={(amount) => set({ amount })}
          keyboardType="decimal-pad"
          placeholder="0,00"
          accessibilityLabel={t("Amount")}
        />
      </Field>
      <Field label={t("Category")}>
        <CategoryPicker
          type={draft.type}
          value={draft.category}
          onChange={(category) => set({ category })}
        />
      </Field>
      {accounts.length > 0 && (
        <Field label={t("Account")}>
          <ChipPicker
            label={t("Account")}
            value={draft.accountId || NONE}
            options={[
              { value: NONE, label: t("No account") },
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
            onChange={(id) => set({ accountId: id === NONE ? "" : id })}
          />
        </Field>
      )}
      <Field label={t("Repeats")}>
        <ChipPicker
          wrap
          label={t("Repeats")}
          value={current}
          options={repeats.map((p) => ({
            value: repeatKey(p.frequency, p.interval),
            label: repeatLabel(p.frequency, p.interval),
          }))}
          onChange={(key) => set(parseRepeatKey(key))}
        />
      </Field>
      {usesDay && (
        <Field
          label={t("On day (optional)")}
          hint={t("Empty: the start date's day. 31 means the month's last day.")}
        >
          <Input
            value={draft.anchorDay}
            onChangeText={(anchorDay) => set({ anchorDay })}
            keyboardType="number-pad"
            placeholder={t("e.g. {example}", { example: 1 })}
            accessibilityLabel={t("On day")}
          />
        </Field>
      )}
      <Field label={t("Starts")}>
        <DateField
          label={t("Starts")}
          value={draft.startDate}
          onChange={(startDate) => set({ startDate })}
        />
      </Field>
      <View className="flex-row items-center justify-between">
        <Text variant="label">{t("Ends")}</Text>
        <Switch
          accessibilityLabel={t("Ends")}
          value={Boolean(draft.endDate)}
          onValueChange={(on) => set({ endDate: on ? draft.startDate : "" })}
        />
      </View>
      {draft.endDate !== "" && (
        <DateField
          label={t("Ends")}
          value={draft.endDate}
          onChange={(endDate) => set({ endDate })}
        />
      )}

      <View className="flex-row items-center justify-between border-t border-border pt-4">
        <View className="flex-1">
          <Text variant="label">{t("Matching bank bookings")}</Text>
          <Text variant="caption">{t("Weekends, late payments and price changes")}</Text>
        </View>
        <Switch
          accessibilityLabel={t("Matching bank bookings")}
          value={hasMatching}
          onValueChange={setHasMatching}
        />
      </View>
      {hasMatching && (
        <>
          <Field label={t("When the date falls on a weekend")}>
            <ChipPicker
              wrap
              label={t("Weekend")}
              value={draft.weekendRoll}
              options={weekendOptions.map((o) => ({ ...o, label: t(o.label) }))}
              onChange={(weekendRoll) => set({ weekendRoll })}
            />
          </Field>
          <Field label={t("Days early or late")} hint={t("Empty: up to 5 days.")}>
            <Input
              value={draft.toleranceDays}
              onChangeText={(toleranceDays) => set({ toleranceDays })}
              keyboardType="number-pad"
              placeholder={t("Automatic")}
              accessibilityLabel={t("Days early or late")}
            />
          </Field>
          <Field
            label={t("Amount may differ by (€)")}
            hint={t("Empty: learned from past bookings.")}
          >
            <Input
              value={draft.amountTolerance}
              onChangeText={(amountTolerance) => set({ amountTolerance })}
              keyboardType="decimal-pad"
              placeholder={t("Automatic")}
              accessibilityLabel={t("Amount may differ by")}
            />
          </Field>
        </>
      )}

      {error && (
        <View accessibilityRole="alert" className="rounded-md bg-expense-soft p-3">
          <Text className="text-sm text-expense">{error}</Text>
        </View>
      )}
      <Button isLoading={isSaving} onPress={save}>
        {isEdit ? t("Save changes") : t("Create series")}
      </Button>
    </Card>
  );
}
