import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCategories } from "@/hooks/useCategories";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import {
  budgetBody,
  type BudgetDraft,
  budgetDraftOf,
  periodOptions,
  toggled,
  warnOptions,
} from "@/lib/budgetView";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Budget, BudgetPeriod } from "@/shared/types";

interface BudgetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edits this budget; without it the dialog creates one. */
  budget?: Budget;
  onSaved: (budget: Budget) => void;
  /** Shows a Delete button (edit only). */
  onDeleted?: () => void;
}

interface SwitchRowProps {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function SwitchRow({ id, label, hint, checked, onChange }: SwitchRowProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={`${id}-hint`}
      />
    </div>
  );
}

/** Create or edit a budget; editing can also delete it. */
export function BudgetFormDialog({
  open,
  onOpenChange,
  budget,
  onSaved,
  onDeleted,
}: BudgetFormDialogProps) {
  const [form, setForm] = useState<BudgetDraft>(budgetDraftOf(budget));
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { categories } = useCategories("expense");
  const { confirm, dialogProps } = useConfirm();

  useEffect(() => {
    if (!open) return;
    setForm(budgetDraftOf(budget));
    setError(null);
  }, [open, budget]);

  const set = (patch: Partial<BudgetDraft>) => setForm((f) => ({ ...f, ...patch }));
  const toggleCategory = (name: string) => set({ categories: toggled(form.categories, name) });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { body, error: problem } = budgetBody(form);
    if (!body) return setError(problem);
    setIsBusy(true);
    setError(null);
    try {
      const saved = budget
        ? await api.patch<Budget>(`/api/budgets/${budget.id}`, body)
        : await api.post<Budget>("/api/budgets", body);
      emit("transactions-changed");
      toast.success(budget ? t("Budget saved") : t("{title} created", { title: saved.title }));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not save the budget")));
    } finally {
      setIsBusy(false);
    }
  };

  const remove = async () => {
    if (!budget) return;
    const ok = await confirm({
      title: t("Delete {title}?", { title: budget.title }),
      description: t("Its bookings are kept; the budget and its list are removed for everyone."),
      confirmLabel: t("Delete budget"),
      destructive: true,
    });
    if (!ok) return;
    setIsBusy(true);
    try {
      await api.delete(`/api/budgets/${budget.id}`);
      toast.success(t("{title} deleted", { title: budget.title }));
      onDeleted?.();
    } catch (err) {
      setError(errorMessage(err, t("Could not delete the budget")));
      setIsBusy(false);
    }
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={budget ? t("Edit budget") : t("New budget")}
        description={t("A limit for a goal or a season. Everyone in this tracker sees it.")}
        footer={
          <>
            {budget && onDeleted && (
              <Button
                variant="ghost"
                className="text-expense sm:mr-auto"
                onClick={remove}
                disabled={isBusy}
              >
                <Trash2 />
                {t("Delete budget")}
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
              {t("Cancel")}
            </Button>
            <Button type="submit" form="budget-form" disabled={isBusy}>
              {isBusy && <Loader2 className="animate-spin" />}
              {budget ? t("Save changes") : t("Create budget")}
            </Button>
          </>
        }
      >
        <form id="budget-form" onSubmit={save} className="flex flex-col gap-5" noValidate>
          {error && <ErrorState title={t("Check the budget")} message={error} />}
          <div className="grid items-start gap-4 sm:grid-cols-[72px_1fr_160px]">
            <Field id="budget-emoji" label={t("Icon")}>
              <Input
                id="budget-emoji"
                value={form.emoji}
                maxLength={4}
                onChange={(e) => set({ emoji: e.target.value })}
                placeholder="🎁"
                className="text-center"
              />
            </Field>
            <Field id="budget-title" label={t("Name")}>
              <Input
                id="budget-title"
                value={form.title}
                onChange={(e) => set({ title: e.target.value })}
                placeholder={t("e.g. Christmas gifts 2027")}
              />
            </Field>
            <Field id="budget-amount" label={t("Budget")}>
              <Input
                id="budget-amount"
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => set({ amount: e.target.value })}
                placeholder="500,00 €"
              />
            </Field>
          </div>
          <div className="flex flex-col gap-2">
            <Label id="budget-period">{t("Period")}</Label>
            <ToggleGroup
              type="single"
              aria-labelledby="budget-period"
              value={form.period}
              onValueChange={(value) => value && set({ period: value as BudgetPeriod })}
              className="w-full"
            >
              {periodOptions.map((o) => (
                <ToggleGroupItem key={o.value} value={o.value} className="flex-1">
                  {t(o.label)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          {form.period === "range" && (
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Field id="budget-start" label={t("From")}>
                <Input
                  id="budget-start"
                  type="date"
                  value={form.startDate}
                  onChange={(e) => set({ startDate: e.target.value })}
                />
              </Field>
              <Field id="budget-end" label={t("To")}>
                <Input
                  id="budget-end"
                  type="date"
                  value={form.endDate}
                  min={form.startDate || undefined}
                  onChange={(e) => set({ endDate: e.target.value })}
                />
              </Field>
            </div>
          )}

          <fieldset className="flex flex-col gap-4 border-t pt-4">
            <legend className="sr-only">{t("What counts")}</legend>
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {t("What counts")}
            </p>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">{t("Categories")}</span>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((c) => {
                  const isOn = form.categories.includes(c.name);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={isOn}
                      onClick={() => toggleCategory(c.name)}
                      className={cn(
                        "inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        isOn
                          ? "border-brand bg-brand-soft text-brand-ink"
                          : "bg-card text-foreground hover:bg-muted",
                      )}
                    >
                      <span aria-hidden="true">{c.emoji}</span>
                      {c.name.charAt(0).toUpperCase() + c.name.slice(1)}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                {t(
                  "Every expense in these categories and dates counts automatically. You can add other bookings by hand.",
                )}
              </p>
            </div>
            <SwitchRow
              id="budget-ask"
              label={t("Suggest matching bookings")}
              hint={t(
                "When a booking from a shop already in the budget comes in, we ask instead of guessing.",
              )}
              checked={form.askOnMatch}
              onChange={(askOnMatch) => set({ askOnMatch })}
            />
            <SwitchRow
              id="budget-items"
              label={t("Item list")}
              hint={t("Plan what you want to buy with an amount each, like gifts per person.")}
              checked={form.itemsEnabled}
              onChange={(itemsEnabled) => set({ itemsEnabled })}
            />
          </fieldset>

          <fieldset className="flex flex-col gap-4 border-t pt-4">
            <legend className="sr-only">{t("Reminders")}</legend>
            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {t("Reminders")}
            </p>
            <SwitchRow
              id="budget-notify"
              label={t("After every booking")}
              hint={t('For example "88 € of 500 € left, 14 days to go"')}
              checked={form.notifyEach}
              onChange={(notifyEach) => set({ notifyEach })}
            />
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <span id="budget-warn" className="text-sm font-medium">
                  {t("Warn at")}
                </span>
                <p className="text-xs text-muted-foreground">{t("Turns amber from this share")}</p>
              </div>
              <ToggleGroup
                type="single"
                aria-labelledby="budget-warn"
                value={form.warnAt}
                onValueChange={(value) => value && set({ warnAt: value })}
              >
                {warnOptions.map((value) => (
                  <ToggleGroupItem key={value} value={value}>
                    {value} %
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </fieldset>
        </form>
      </ResponsiveDialog>
      <ConfirmDialog {...dialogProps} />
    </>
  );
}
