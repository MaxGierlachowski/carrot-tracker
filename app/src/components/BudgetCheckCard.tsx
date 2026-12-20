import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { amountOf, budgetIcon, leftLabel, reminderLine, suggestionKey } from "@/lib/budgetView";
import type { BudgetSuggestion } from "@/shared/types";

import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { usePendingBudgets } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";

import { Amount } from "./Amount";
import { BudgetMeter } from "./BudgetMeter";
import { MerchantAvatar } from "./MerchantAvatar";
import { Button } from "./ui/button";
import { Card, CardHeader } from "./ui/card";
import { Text } from "./ui/text";

const seenKey = "carrot-budget-seen";

/**
 * The web's BudgetCheckCard on the overview: bookings that came in and might
 * belong to a budget, and what was counted lately. Dismissed ones stay hidden
 * on this device. Renders nothing when there is nothing to check.
 */
export function BudgetCheckCard() {
  const { data } = usePendingBudgets();
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(seenKey)
      .then((stored) => setSeen(new Set(JSON.parse(stored ?? "[]") as string[])))
      .catch(() => setSeen(new Set()));
  }, []);

  if (!seen) return null;

  const dismiss = (s: BudgetSuggestion) => {
    const next = new Set(seen).add(suggestionKey(s));
    // Only the newest entries matter; keep the list from growing forever.
    SecureStore.setItemAsync(seenKey, JSON.stringify([...next].slice(-300))).catch(() => {});
    setSeen(next);
  };

  const decide = async (s: BudgetSuggestion, isIn: boolean) => {
    setBusy(suggestionKey(s));
    try {
      const path = `/api/budgets/${s.budgetId}/transactions`;
      const body = { transactionIds: [s.transaction.id] };
      await (isIn ? api.post(path, body) : api.delete(path, body));
      dismiss(s);
      invalidateMoney();
      if (isIn) notify(`${s.budgetTitle}: ${reminderLine(amountOf(s), s.status)}`);
    } catch (err) {
      notifyError(err, "Could not update the budget");
    } finally {
      setBusy(null);
    }
  };

  const suggested = (data?.suggested ?? []).filter((s) => !seen.has(suggestionKey(s)));
  const counted = (data?.counted ?? []).filter((s) => !seen.has(suggestionKey(s)));
  if (!suggested.length && !counted.length) return null;

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="Budget check"
        description="New bookings and what they mean for your budgets"
      />
      {suggested.map((s) => (
        <View key={suggestionKey(s)} className="gap-3 border-t border-border px-4 py-4">
          <BookingLine s={s} label={`Part of ${s.budgetTitle}?`} />
          <BudgetMeter
            status={s.status}
            spentLabel="If it counts"
            leftLabel={leftLabel(s.status)}
          />
          <View className="flex-row gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy === suggestionKey(s)}
              onPress={() => void decide(s, false)}
            >
              Not this time
            </Button>
            <Button
              size="sm"
              disabled={busy === suggestionKey(s)}
              onPress={() => void decide(s, true)}
            >
              Count it
            </Button>
          </View>
        </View>
      ))}
      {counted.map((s) => (
        <View key={suggestionKey(s)} className="gap-3 border-t border-border px-4 py-4">
          <BookingLine
            s={s}
            label={`Counted in ${budgetIcon({ emoji: s.budgetEmoji })} ${s.budgetTitle}`}
          />
          <BudgetMeter
            status={s.status}
            spentLabel={reminderLine(amountOf(s), s.status)}
            leftLabel=""
          />
          <Button variant="ghost" size="sm" className="self-end" onPress={() => dismiss(s)}>
            Got it
          </Button>
        </View>
      ))}
    </Card>
  );
}

function BookingLine({ s, label }: { s: BudgetSuggestion; label: string }) {
  const t = s.transaction;
  return (
    <View className="flex-row items-center gap-3">
      <MerchantAvatar name={t.merchant?.name ?? t.description} logoUrl={t.merchant?.logoUrl} />
      <View className="flex-1">
        <Text className="text-sm font-medium" numberOfLines={1}>
          {t.description}
        </Text>
        <Text variant="caption" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Amount value={t.amount} kind={t.type} />
    </View>
  );
}
