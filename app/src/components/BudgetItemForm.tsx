import { t } from "@/lib/i18n";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { itemBody, itemDraftOf, saveItem, toggled } from "@/lib/budgetView";
import { formatDate } from "@/lib/format";
import type { BudgetItem, Transaction } from "@/shared/types";

import { api } from "~/lib/api";
import { confirm, notify } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { cn } from "~/lib/utils";

import { Amount } from "./Amount";
import { SurpriseField } from "./SurpriseField";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/input";
import { Text } from "./ui/text";

interface BudgetItemFormProps {
  budgetId: string;
  /** Edits this item; without it the form adds one. */
  item?: BudgetItem;
  /** Counted bookings free to pay for this item. */
  choices: Transaction[];
  onDone: () => void;
}

/** The web's BudgetItemDialog: an item list entry and the bookings that paid for it. */
export function BudgetItemForm({ budgetId, item, choices, onDone }: BudgetItemFormProps) {
  const [draft, setDraft] = useState(() => itemDraftOf(item));
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...patch }));

  const run = async (action: () => Promise<unknown>, done: string, fallback: string) => {
    setIsBusy(true);
    setError(null);
    try {
      await action();
      invalidateMoney();
      notify(done);
      onDone();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setIsBusy(false);
    }
  };

  const save = () => {
    const { body, error: problem } = itemBody(draft);
    if (!body) return setError(problem);
    void run(
      () => saveItem(api, budgetId, item, body, draft.transactionIds),
      item ? t("Item saved") : t("{title} added", { title: body.title }),
      t("Could not save the item"),
    );
  };

  const remove = async () => {
    if (!item) return;
    const ok = await confirm({
      title: t("Remove {title}?", { title: item.title }),
      confirmLabel: t("Remove"),
      isDestructive: true,
    });
    if (!ok) return;
    void run(
      () => api.delete(`/api/budgets/${budgetId}/items/${item.id}`),
      t("{title} removed from the list", { title: item.title }),
      t("Could not remove the item"),
    );
  };

  return (
    <View className="gap-4">
      {error && <Text className="text-sm text-expense">{error}</Text>}
      <View className="flex-row gap-3">
        <Field label={t("For")} className="flex-1">
          <Input
            value={draft.title}
            onChangeText={(title) => set({ title })}
            placeholder={t("e.g. Mum")}
          />
        </Field>
        <Field label={t("Planned")} className="w-32">
          <Input
            value={draft.planned}
            onChangeText={(planned) => set({ planned })}
            keyboardType="decimal-pad"
            placeholder="80,00 €"
          />
        </Field>
      </View>
      <Field label={t("Idea (optional)")}>
        <Input
          value={draft.note}
          onChangeText={(note) => set({ note })}
          placeholder={t("e.g. Cookbook and apron")}
        />
      </Field>
      <Field label={t("Paid with")}>
        {choices.length === 0 ? (
          <Text variant="caption">
            {t("No counted booking is free to link yet. Add the booking to the budget first.")}
          </Text>
        ) : (
          <View className="overflow-hidden rounded-lg border border-border">
            {choices.map((tx) => {
              const isOn = draft.transactionIds.includes(tx.id);
              return (
                <Pressable
                  key={tx.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isOn }}
                  onPress={() => set({ transactionIds: toggled(draft.transactionIds, tx.id) })}
                  className={cn(
                    "min-h-12 flex-row items-center gap-3 border-b border-border px-3 py-2 last:border-b-0",
                    isOn && "bg-brand-soft",
                  )}
                >
                  <View className="flex-1">
                    <Text className="text-sm font-medium" numberOfLines={1}>
                      {tx.description}
                    </Text>
                    <Text variant="caption">{formatDate(tx.date)}</Text>
                  </View>
                  <Amount value={tx.amount} kind={tx.type} />
                </Pressable>
              );
            })}
          </View>
        )}
      </Field>
      <SurpriseField
        value={draft.surpriseUntil}
        onChange={(surpriseUntil) => set({ surpriseUntil })}
      />
      <View className="flex-row gap-3">
        {item && (
          <Button variant="ghost" onPress={remove} disabled={isBusy}>
            {t("Remove")}
          </Button>
        )}
        <Button variant="outline" className="flex-1" onPress={onDone} disabled={isBusy}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" onPress={save} isLoading={isBusy}>
          {item ? t("Save") : t("Add item")}
        </Button>
      </View>
    </View>
  );
}
