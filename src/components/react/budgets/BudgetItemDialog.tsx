import { format } from "date-fns";
import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Amount } from "@/components/react/shared/Amount";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { SurpriseField } from "@/components/react/shared/SurpriseField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { parseDateString } from "@/lib/format";
import type { BudgetItem, Transaction } from "@/shared/types";

interface BudgetItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  budgetId: string;
  /** Edits this item; without it the dialog adds one. */
  item?: BudgetItem;
  /** The budget's counted bookings, to pick what paid for the item. */
  transactions: Transaction[];
  /** Bookings already paying for another item. */
  takenIds: Set<string>;
}

/** Add or edit a gift list entry and link the bookings that paid for it. */
export function BudgetItemDialog({
  open,
  onOpenChange,
  budgetId,
  item,
  transactions,
  takenIds,
}: BudgetItemDialogProps) {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [planned, setPlanned] = useState("");
  const [surpriseUntil, setSurpriseUntil] = useState("");
  const [linked, setLinked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(item?.title ?? "");
    setNote(item?.note ?? "");
    setPlanned(item ? toAmountInput(item.plannedAmount) : "");
    setSurpriseUntil(item?.surpriseUntil ?? "");
    setLinked(new Set(item?.transactionIds ?? []));
    setError(null);
  }, [open, item]);

  const choices = transactions.filter((t) => t.type === "expense" && !takenIds.has(t.id));
  const base = `/api/budgets/${budgetId}/items`;

  const toggle = (id: string) =>
    setLinked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const plannedAmount = planned.trim() ? parseAmountInput(planned) : 0;
    if (!title.trim()) return setError("Say who or what it is for.");
    if (!(plannedAmount >= 0)) return setError("Enter the planned amount, e.g. 80.");
    setIsBusy(true);
    setError(null);
    try {
      const body = {
        title: title.trim(),
        note: note.trim() || null,
        plannedAmount,
        surpriseUntil: surpriseUntil || null,
      };
      const transactionIds = [...linked];
      if (item) {
        await api.patch(`${base}/${item.id}`, { ...body, transactionIds });
      } else {
        const created = await api.post<BudgetItem>(base, body);
        if (transactionIds.length) await api.patch(`${base}/${created.id}`, { transactionIds });
      }
      emit("transactions-changed");
      toast.success(item ? "Item saved" : `${body.title} added`);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, "Could not save the item"));
    } finally {
      setIsBusy(false);
    }
  };

  const remove = async () => {
    if (!item) return;
    setIsBusy(true);
    try {
      await api.delete(`${base}/${item.id}`);
      emit("transactions-changed");
      toast.success(`${item.title} removed from the list`);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, "Could not remove the item"));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={item ? "Edit item" : "Add to the list"}
      description="Plan an amount, then link the booking once it is bought."
      footer={
        <>
          {item && (
            <Button
              variant="ghost"
              className="text-expense sm:mr-auto"
              onClick={remove}
              disabled={isBusy}
            >
              <Trash2 />
              Remove
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
            Cancel
          </Button>
          <Button type="submit" form="budget-item-form" disabled={isBusy}>
            {isBusy && <Loader2 className="animate-spin" />}
            {item ? "Save" : "Add item"}
          </Button>
        </>
      }
    >
      <form id="budget-item-form" onSubmit={save} className="flex flex-col gap-4" noValidate>
        {error && <ErrorState title="Check the item" message={error} />}
        <div className="grid items-start gap-4 sm:grid-cols-[1fr_140px]">
          <Field id="item-title" label="For">
            <Input
              id="item-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Mum"
            />
          </Field>
          <Field id="item-planned" label="Planned">
            <Input
              id="item-planned"
              inputMode="decimal"
              value={planned}
              onChange={(e) => setPlanned(e.target.value)}
              placeholder="80,00 €"
            />
          </Field>
        </div>
        <Field id="item-note" label="Idea (optional)">
          <Input
            id="item-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Cookbook and apron"
          />
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Paid with</span>
          {choices.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No counted booking is free to link yet. Add the booking to the budget first.
            </p>
          ) : (
            <ul className="max-h-[35dvh] overflow-y-auto rounded-lg border">
              {choices.map((t) => (
                <li key={t.id} className="border-b last:border-b-0">
                  <Label
                    htmlFor={`item-tx-${t.id}`}
                    className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 font-normal hover:bg-muted/60"
                  >
                    <Checkbox
                      id={`item-tx-${t.id}`}
                      checked={linked.has(t.id)}
                      onCheckedChange={() => toggle(t.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.description}</span>
                      <span className="block text-xs text-muted-foreground">
                        {format(parseDateString(t.date), "d MMM yyyy")}
                      </span>
                    </span>
                    <Amount value={t.amount} kind={t.type} />
                  </Label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <SurpriseField id="item-surprise" value={surpriseUntil} onChange={setSurpriseUntil} />
      </form>
    </ResponsiveDialog>
  );
}
