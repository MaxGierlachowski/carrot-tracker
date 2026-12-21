import { t, tn } from "@/lib/i18n";
import { formatPattern, formatCurrency, parseDateString } from "@/lib/format";

import { useState } from "react";
import { View } from "react-native";

import { getCategoryLabel } from "@/lib/categories";
import { repeatLabel } from "@/lib/recurring/summary";
import type { RecurringSuggestion } from "@/shared/types";

import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useCategories } from "~/lib/queries";

import { Amount } from "./Amount";
import { ChipPicker } from "./ChipPicker";
import { MerchantAvatar } from "./MerchantAvatar";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Field, Input } from "./ui/input";
import { Text } from "./ui/text";

const short = (date: string) => formatPattern(parseDateString(date), "d MMM yyyy");

/** One payment pattern found in the bookings: add it as a series, or say it is not one. */
export function SuggestionCard({ suggestion: s }: { suggestion: RecurringSuggestion }) {
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(s.description);
  const [category, setCategory] = useState(s.category);
  const [amount, setAmount] = useState(String(s.amount));
  const [busy, setBusy] = useState<"accept" | "dismiss" | null>(null);
  const { data: categories = [] } = useCategories(s.type);

  const run = async (action: "accept" | "dismiss") => {
    setBusy(action);
    try {
      if (action === "accept") {
        const value = Number(amount.replace(",", "."));
        await api.post("/api/recurring/suggestions/accept", {
          id: s.id,
          ...(isEditing && {
            description: name.trim() || undefined,
            category,
            amount: Number.isFinite(value) && value > 0 ? value : undefined,
          }),
        });
        notify(t("{name} is now a series", { name: name.trim() || s.description }));
      } else {
        await api.post("/api/recurring/suggestions/dismiss", {
          merchantKey: s.merchantKey,
          type: s.type,
          amount: s.amount,
        });
        notify(t("We won't suggest {description} again", { description: s.description }));
      }
      await invalidateMoney();
    } catch (err) {
      notifyError(err);
      setBusy(null);
    }
  };

  const range =
    s.minAmount !== s.maxAmount
      ? ` · ${t("{from} to {to}", { from: formatCurrency(s.minAmount), to: formatCurrency(s.maxAmount) })}`
      : "";

  const line = [
    repeatLabel(s.frequency, s.interval),
    tn("{count} booking since {date}", "{count} bookings since {date}", s.occurrences, {
      date: short(s.firstDate),
    }),
    s.nextExpectedDate && t("next {date}", { date: short(s.nextExpectedDate) }),
    range,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-start gap-3">
        <MerchantAvatar name={s.description} />
        <View className="flex-1">
          <Text className="text-base font-medium" numberOfLines={1}>
            {s.description}
          </Text>
          <Text variant="caption">{line}</Text>
        </View>
        <Amount value={s.amount} kind={s.type} />
      </View>
      {isEditing && (
        <>
          <Field label={t("Name")}>
            <Input value={name} onChangeText={setName} accessibilityLabel={t("Name")} />
          </Field>
          <Field label={t("Category")}>
            <ChipPicker
              label={t("Category")}
              value={category}
              options={categories.map((c) => ({
                value: c.name,
                label: getCategoryLabel(c.name),
                emoji: c.emoji,
              }))}
              onChange={setCategory}
            />
          </Field>
          <Field label={t("Amount (€)")}>
            <Input
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              accessibilityLabel={t("Amount")}
            />
          </Field>
        </>
      )}
      <View className="flex-row flex-wrap gap-2">
        <Button
          size="sm"
          isLoading={busy === "accept"}
          disabled={busy !== null}
          onPress={() => run("accept")}
        >
          {t("Add as series")}
        </Button>
        {!isEditing && (
          <Button size="sm" variant="outline" onPress={() => setIsEditing(true)}>
            {t("Edit first")}
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          isLoading={busy === "dismiss"}
          disabled={busy !== null}
          onPress={() => run("dismiss")}
        >
          {t("Not recurring")}
        </Button>
      </View>
    </Card>
  );
}
