import { Check, Loader2 } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { AccountSelect } from "@/components/forms/fields/AccountSelect";
import { AmountField } from "@/components/forms/fields/AmountField";
import { CategoryChips } from "@/components/forms/fields/CategoryChips";
import { CategorySelect } from "@/components/forms/fields/CategorySelect";
import { RecurrenceFields } from "@/components/forms/fields/RecurrenceFields";
import { remindBudgets } from "@/components/react/budgets/budgetReminders";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { SurpriseField } from "@/components/react/shared/SurpriseField";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAccounts } from "@/hooks/useAccounts";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import { draftProblem, saveDraft, useTransactionDraft } from "@/lib/transactionDraft";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/shared/types";

export interface TransactionFormProps {
  type: TransactionType;
  /** `page`: the desktop Add page. `sheet`: the mobile bottom sheet, with category chips. */
  variant?: "page" | "sheet";
  /** After a plain save. Without it the page goes to the transactions list. */
  onSuccess?: () => void;
  onCancel?: () => void;
}

/** Records a new booking or series, in either direction. Editing has its own dialog. */
export default function TransactionForm({
  type,
  variant = "page",
  onSuccess,
  onCancel,
}: TransactionFormProps) {
  const isSheet = variant === "sheet";
  const { draft, set, next } = useTransactionDraft();
  const { accounts } = useAccounts();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isExpense = type === "expense";

  // A new booking goes to the first account unless the user picks another.
  useEffect(() => {
    if (!draft.accountId && accounts[0]) set("accountId")(accounts[0].id);
  }, [accounts, draft.accountId, set]);

  const save = async (andAnother: boolean) => {
    const problem = draftProblem(draft, accounts.length > 0);
    if (problem) {
      setError(problem);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const saved = await saveDraft(api, type, draft);
      if (!saved) emit("recurring-changed");
      emit("transactions-changed");
      toast.success(
        draft.isRecurring
          ? isExpense
            ? t("Recurring expense added")
            : t("Recurring income added")
          : isExpense
            ? t("Expense saved")
            : t("Income saved"),
      );
      // Before navigating: the reminder is queued and shown on the next page.
      if (saved) await remindBudgets(saved.id);
      if (andAnother) {
        next();
        document.getElementById("tx-amount")?.focus();
      } else if (onSuccess) {
        onSuccess();
      } else {
        window.location.href = "/dashboard/transactions";
      }
    } catch (err) {
      setError(
        errorMessage(
          err,
          isExpense ? t("Could not save the expense") : t("Could not save the income"),
        ),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(false);
  };

  const saveLabel = isExpense ? t("Save expense") : t("Save income");

  return (
    <form
      onSubmit={submit}
      noValidate
      className={cn("flex flex-col gap-5 max-lg:gap-4", isSheet && "flex-1")}
    >
      {error && <ErrorState title={t("Not saved yet")} message={error} />}
      <AmountField id="tx-amount" value={draft.amount} onChange={set("amount")} />
      <Field
        id="tx-description"
        label={t("Description")}
        hint={isSheet ? undefined : t("Shown in lists and used to find the merchant.")}
      >
        <Input
          id="tx-description"
          value={draft.description}
          onChange={(e) => set("description")(e.target.value)}
          placeholder={type === "expense" ? t("e.g. REWE Markt") : t("e.g. Salary December")}
          aria-describedby={isSheet ? undefined : "tx-description-hint"}
          required
        />
      </Field>
      {isSheet && (
        <CategoryChips
          id="tx-category"
          type={type}
          value={draft.category}
          onChange={set("category")}
        />
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {!draft.isRecurring && (
          <Field id="tx-date" label={t("Date")}>
            <Input
              id="tx-date"
              type="date"
              value={draft.date}
              onChange={(e) => set("date")(e.target.value)}
              required
            />
          </Field>
        )}
        <Field
          id="tx-account"
          label={t("Account")}
          className={cn(draft.isRecurring && "col-span-2")}
        >
          <AccountSelect id="tx-account" value={draft.accountId} onChange={set("accountId")} />
        </Field>
      </div>
      {!isSheet && (
        <Field
          id="tx-category"
          label={t("Category")}
          hint={t("Leave empty to have one picked automatically after saving.")}
        >
          <CategorySelect
            id="tx-category"
            type={type}
            value={draft.category}
            onChange={set("category")}
            placeholder={t("Pick automatically")}
          />
        </Field>
      )}
      <div className={cn(!isSheet && "border-t pt-5")}>
        <RecurrenceFields draft={draft} set={set} isCompact={isSheet} />
      </div>
      {type === "expense" && !draft.isRecurring && (
        <SurpriseField
          id="tx-surprise"
          value={draft.surpriseUntil}
          onChange={set("surpriseUntil")}
        />
      )}
      {isSheet ? (
        <div className="sticky bottom-0 -mx-4 mt-auto border-t bg-card px-4 pt-3 pb-7">
          <Button type="submit" size="lg" className="w-full" disabled={isSaving}>
            {isSaving && <Loader2 className="animate-spin" />}
            {saveLabel}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
          {onCancel ? (
            <Button type="button" variant="ghost" onClick={onCancel}>
              {t("Cancel")}
            </Button>
          ) : (
            <Button type="button" variant="ghost" asChild>
              <a href="/dashboard/transactions">{t("Cancel")}</a>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={() => void save(true)}
          >
            {t("Save and add another")}
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Check />}
            {saveLabel}
          </Button>
        </div>
      )}
    </form>
  );
}
