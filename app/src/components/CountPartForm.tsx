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
      notify(part === null ? "The whole booking counts" : "Only part of it counts now");
      onDone();
    } catch (err) {
      setError(errorMessage(err, "Could not change what counts"));
    } finally {
      setIsSaving(false);
    }
  };

  const submit = () => {
    const part = parseAmountInput(amount);
    if (!(part > 0)) return setError("Enter an amount above zero, e.g. 100.");
    if (part > transaction.amount) {
      return setError(`It can be at most the booking, ${formatCurrency(transaction.amount)}.`);
    }
    void save(part);
  };

  return (
    <View className="gap-4">
      <Text variant="caption">
        {transaction.description}, {formatCurrency(transaction.amount)}. For example your share when
        you paid for the whole group.
      </Text>
      {error && <Text className="text-sm text-expense">{error}</Text>}
      <Field label={`Counts for ${budget.title}`}>
        <Input
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          accessibilityLabel={`Counts for ${budget.title}`}
        />
      </Field>
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onDone} disabled={isSaving}>
          Cancel
        </Button>
        <Button className="flex-1" onPress={submit} isLoading={isSaving}>
          Save
        </Button>
      </View>
      <Button variant="ghost" onPress={() => void save(null)} disabled={isSaving}>
        Count all of it
      </Button>
    </View>
  );
}
