import { format } from "date-fns";
import { Loader2, Trash2 } from "lucide-react";
import { type SubmitEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { AccountSelect } from "@/components/forms/fields/AccountSelect";
import { CategorySelect } from "@/components/forms/fields/CategorySelect";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { SurpriseField } from "@/components/react/shared/SurpriseField";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/useApi";
import { useCategoryActions } from "@/hooks/useCategoryActions";
import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import { api, errorMessage } from "@/lib/api-client";
import type { EditMode } from "@/lib/edit-types";
import { emit } from "@/lib/events";
import { formatCurrency, parseDateString } from "@/lib/format";
import { frequencyLabel } from "@/lib/transactionDisplay";
import type { RecurringTemplate, Transaction } from "@/shared/types";

import { SeriesScopeFieldset } from "./SeriesScopeFieldset";
import { TxLead } from "./TxLead";

interface EditTransactionDialogProps {
  transaction: Transaction | null;
  onOpenChange: (open: boolean) => void;
  /** "Delete…": closes this dialog and starts the delete flow. */
  onDelete: (transaction: Transaction) => void;
}

interface SeriesDetail {
  series: RecurringTemplate;
  occurrences: Transaction[];
}

const formId = "edit-transaction-form";

/**
 * Edits one transaction. A booking that belongs to a series also asks how far
 * the change reaches (`PATCH ?mode=single|future|all`).
 */
export function EditTransactionDialog({
  transaction,
  onOpenChange,
  onDelete,
}: EditTransactionDialogProps) {
  const { offerApplySimilar } = useCategoryActions();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [category, setCategory] = useState("");
  const [accountId, setAccountId] = useState("");
  const [surpriseUntil, setSurpriseUntil] = useState("");
  const [mode, setMode] = useState<EditMode>("single");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recurringId = transaction?.recurringId ?? null;
  const { data: detail } = useApi<SeriesDetail>(
    recurringId ? `/api/recurring/${recurringId}` : null,
  );

  useEffect(() => {
    if (!transaction) return;
    setDescription(transaction.description);
    setAmount(toAmountInput(transaction.amount));
    setDate(transaction.date);
    setCategory(transaction.category);
    setAccountId(transaction.accountId ?? "");
    setSurpriseUntil(transaction.surpriseUntil ?? "");
    setMode("single");
    setError(null);
  }, [transaction]);

  if (!transaction) return null;

  const parsedAmount = parseAmountInput(amount);
  const isAmountChanged = Number.isFinite(parsedAmount) && parsedAmount !== transaction.amount;
  const isAmountInvalid = amount !== "" && !Number.isFinite(parsedAmount);
  const occurrences = detail?.occurrences ?? null;
  const series = detail?.series;
  const canSurprise = Boolean(transaction.isMine) && transaction.type === "expense";

  const save = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter an amount above zero, e.g. 42,90.");
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await api.patch(`/api/transactions/${transaction.id}?mode=${mode}`, {
        description: description.trim(),
        amount: parsedAmount,
        category,
        // A series edit cannot move dates; only a single booking can.
        ...(mode === "single" ? { date } : {}),
        accountId: accountId || null,
        ...(canSurprise && mode === "single" ? { surpriseUntil: surpriseUntil || null } : {}),
      });
      emit("transactions-changed");
      if (recurringId) emit("recurring-changed");
      toast.success("Changes saved");
      onOpenChange(false);
      if (mode === "single" && category !== transaction.category) {
        void offerApplySimilar(transaction.id);
      }
    } catch (err) {
      setError(errorMessage(err, "Could not save the changes"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ResponsiveDialog
      open
      onOpenChange={onOpenChange}
      sectioned
      icon={<TxLead row={transaction} />}
      title={`Edit ${transaction.description}`}
      description={
        series
          ? `Part of the series ${series.description}, ${frequencyLabel(series.frequency, series.interval)} since ${format(parseDateString(series.startDate), "MMMM yyyy")}`
          : transaction.type === "expense"
            ? "Expense"
            : "Income"
      }
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            variant="ghost"
            className="sm:mr-auto"
            onClick={() => onDelete(transaction)}
          >
            <Trash2 />
            Delete…
          </Button>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={isSaving || transaction.isHidden}>
            {isSaving && <Loader2 className="animate-spin" />}
            Save changes
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={save} className="grid gap-4">
        {error && <ErrorState title="Not saved" message={error} />}
        {transaction.isHidden && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            Someone in this tracker keeps this booking a surprise until{" "}
            {format(parseDateString(transaction.surpriseUntil!), "d MMMM")}. Only they can change it
            before then.
          </p>
        )}
        <Field id="edit-description" label="Description">
          <Input
            id="edit-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="edit-amount"
            label="Amount"
            error={isAmountInvalid ? "Use digits and a decimal comma, e.g. 15,99." : undefined}
            hint={isAmountChanged ? `Was ${formatCurrency(transaction.amount)}` : undefined}
          >
            <Input
              id="edit-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={isAmountInvalid || undefined}
              aria-describedby={isAmountChanged || isAmountInvalid ? "edit-amount-hint" : undefined}
              required
            />
          </Field>
          <Field
            id="edit-date"
            label="Date"
            hint={mode === "single" ? undefined : "Only a single booking can move to another day."}
          >
            <Input
              id="edit-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={mode !== "single"}
              aria-describedby={mode === "single" ? undefined : "edit-date-hint"}
              required
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="edit-category" label="Category">
            <CategorySelect
              id="edit-category"
              type={transaction.type}
              value={category}
              onChange={setCategory}
            />
          </Field>
          <Field id="edit-account" label="Account">
            <AccountSelect id="edit-account" value={accountId} onChange={setAccountId} />
          </Field>
        </div>
        {recurringId && (
          <SeriesScopeFieldset
            value={mode}
            onChange={setMode}
            date={transaction.date}
            amount={transaction.amount}
            pastCount={occurrences && occurrences.filter((o) => o.date < transaction.date).length}
            totalCount={occurrences && occurrences.length}
          />
        )}
        {canSurprise && mode === "single" && (
          <SurpriseField id="edit-surprise" value={surpriseUntil} onChange={setSurpriseUntil} />
        )}
      </form>
    </ResponsiveDialog>
  );
}
