import { t } from "@/lib/i18n";
import { useState } from "react";
import { View } from "react-native";

import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import { errorMessage } from "@/lib/api-client";
import { countedAmount } from "@/lib/budgets";
import { setCountedAmount } from "@/lib/budgetView";
import { formatCurrency } from "@/lib/format";
import type { Budget, Transaction } from "@/shared/types";

import { api } from "~/lib/api";
import { notify } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";

import { Button } from "./ui/button";
import { Field, Input } from "./ui/input";
import { Text } from "./ui/text";

interface CountPartFormProps {
  budget: Budget;
  transaction: Transaction;
  onDone: () => void;
}

/** The web's CountPartDialog: counts only part of a booking, e.g. your share of a group dinner. */
export function CountPartForm({ budget, transaction, onDone }: CountPartFormProps) {
  const [amount, setAmount] = useState(() => toAmountInput(countedAmount(budget, transaction)));
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const save = async (part: number | null) => {
    setIsSaving(true);
    setError(null);
    try {
      await setCountedAmount(api, budget.id, transaction.id, part);
      invalidateMoney();
      notify(part === null ? t("The whole booking counts") : t("Only part of it counts now"));
      onDone();
    } catch (err) {
      setError(errorMessage(err, t("Could not change what counts")));
    } finally {
      setIsSaving(false);
    }
  };

  const submit = () => {
    const part = parseAmountInput(amount);
    if (!(part > 0)) return setError(t("Enter an amount above zero, e.g. 100."));
    if (part > transaction.amount) {
      return setError(
        t("It can be at most the booking, {amount}.", {
          amount: formatCurrency(transaction.amount),
        }),
      );
    }
    void save(part);
  };

  return (
    <View className="gap-4">
      <Text variant="caption">
        {t("{description}, {amount}. For example your share when you paid for the whole group.", {
          description: transaction.description,
          amount: formatCurrency(transaction.amount),
        })}
      </Text>
      {error && <Text className="text-sm text-expense">{error}</Text>}
      <Field label={t("Counts for {title}", { title: budget.title })}>
        <Input
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          accessibilityLabel={t("Counts for {title}", { title: budget.title })}
        />
      </Field>
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onDone} disabled={isSaving}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" onPress={submit} isLoading={isSaving}>
          {t("Save")}
        </Button>
      </View>
      <Button variant="ghost" onPress={() => void save(null)} disabled={isSaving}>
        {t("Count all of it")}
      </Button>
    </View>
  );
}
