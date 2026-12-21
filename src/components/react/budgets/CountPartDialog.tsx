import { Loader2 } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import { api, errorMessage } from "@/lib/api-client";
import { countedAmount } from "@/lib/budgets";
import { setCountedAmount } from "@/lib/budgetView";
import { emit } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Budget, Transaction } from "@/shared/types";

interface CountPartDialogProps {
  budget: Budget;
  /** The booking to split; null keeps the dialog closed. */
  transaction: Transaction | null;
  onOpenChange: (open: boolean) => void;
}

/** Counts only part of a booking, e.g. your share of a dinner you paid for everyone. */
export function CountPartDialog({ budget, transaction, onOpenChange }: CountPartDialogProps) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (transaction) setAmount(toAmountInput(countedAmount(budget, transaction)));
    setError(null);
  }, [budget, transaction]);

  if (!transaction) return null;

  const save = async (part: number | null) => {
    setIsSaving(true);
    setError(null);
    try {
      await setCountedAmount(api, budget.id, transaction.id, part);
      emit("transactions-changed");
      toast.success(
        part === null ? t("The whole booking counts") : t("Only part of it counts now"),
      );
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not change what counts")));
    } finally {
      setIsSaving(false);
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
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
    <ResponsiveDialog
      open
      onOpenChange={onOpenChange}
      title={t("Count only part of it")}
      description={t(
        "{description}, {amount}. For example your share when you paid for the whole group.",
        { description: transaction.description, amount: formatCurrency(transaction.amount) },
      )}
      footer={
        <>
          <Button variant="ghost" className="sm:mr-auto" onClick={() => void save(null)}>
            {t("Count all of it")}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="count-part-form" disabled={isSaving}>
            {isSaving && <Loader2 className="animate-spin" />}
            {t("Save")}
          </Button>
        </>
      }
    >
      <form id="count-part-form" onSubmit={submit} className="grid gap-4" noValidate>
        {error && <ErrorState title={t("Not saved")} message={error} />}
        <Field id="count-part" label={t("Counts for {title}", { title: budget.title })}>
          <Input
            id="count-part"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
          />
        </Field>
      </form>
    </ResponsiveDialog>
  );
}
