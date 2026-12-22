import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useCategories } from "@/hooks/useCategories";
import { api, errorMessage } from "@/lib/api-client";
import { getCategoryLabel } from "@/lib/categories";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import { draftToBody, type SeriesDraft, validateDraft } from "@/lib/recurring/draft";
import type { Account, TransactionType } from "@/shared/types";

import { MatchingFields } from "./MatchingFields";
import { ScheduleFields } from "./ScheduleFields";

interface SeriesFormDialogProps {
  /** The series to edit or create; null keeps the dialog closed. */
  draft: SeriesDraft | null;
  onOpenChange: (open: boolean) => void;
  accounts: Account[];
}

export type SetDraft = (patch: Partial<SeriesDraft>) => void;

const noAccount = "none";

/** Create or edit a recurring series. */
export function SeriesFormDialog({
  draft: initial,
  onOpenChange,
  accounts,
}: SeriesFormDialogProps) {
  const [draft, setDraftState] = useState<SeriesDraft | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const { categories } = useCategories(initial ? (draft?.type ?? initial.type) : "expense");

  useEffect(() => {
    if (!initial) return;
    setDraftState(initial);
    setError(null);
  }, [initial]);

  const set: SetDraft = (patch) => setDraftState((d) => (d ? { ...d, ...patch } : d));
  const isEdit = Boolean(draft?.id);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const problem = validateDraft(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const { type, ...body } = draftToBody(draft);
      if (draft.id) await api.put(`/api/recurring/${draft.id}`, body);
      else await api.post("/api/recurring", { type, ...body });
      // The server rewrites the bookings a series produced, so both lists refresh.
      emit("recurring-changed");
      emit("transactions-changed");
      toast.success(
        isEdit
          ? t("Series saved")
          : t("{description} is now a series", { description: body.description }),
      );
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not save the series")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ResponsiveDialog
      open={initial !== null}
      onOpenChange={onOpenChange}
      title={isEdit ? t("Edit series") : t("New series")}
      description={
        isEdit
          ? t("Changes also apply to the bookings this series already created.")
          : t("Bookings are created from this series on their due dates.")
      }
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="series-form" disabled={isSaving}>
            {isSaving && <Loader2 className="animate-spin" />}
            {isEdit ? t("Save changes") : t("Create series")}
          </Button>
        </>
      }
    >
      {draft && (
        <form id="series-form" onSubmit={save} className="flex flex-col gap-4" noValidate>
          {error && <ErrorState title={t("Check the series")} message={error} />}
          {!isEdit && (
            <ToggleGroup
              type="single"
              aria-label={t("Type")}
              value={draft.type}
              onValueChange={(value) =>
                // Categories differ per direction, so a switch clears the pick.
                value && set({ type: value as TransactionType, category: "" })
              }
              className="w-full"
            >
              <ToggleGroupItem value="expense">{t("Expense")}</ToggleGroupItem>
              <ToggleGroupItem value="income">{t("Income")}</ToggleGroupItem>
            </ToggleGroup>
          )}
          <Field id="series-name" label={t("Name")}>
            <Input
              id="series-name"
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              placeholder={t("e.g. Netflix or Rent")}
              autoComplete="off"
            />
          </Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field id="series-amount" label={t("Amount (€)")}>
              <Input
                id="series-amount"
                inputMode="decimal"
                value={draft.amount}
                onChange={(e) => set({ amount: e.target.value })}
                placeholder="0,00"
              />
            </Field>
            <Field id="series-category" label={t("Category")}>
              <Select value={draft.category} onValueChange={(category) => set({ category })}>
                <SelectTrigger id="series-category" className="w-full">
                  <SelectValue placeholder={t("Choose a category")} />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.name}>
                      {c.emoji} {getCategoryLabel(c.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field id="series-account" label={t("Account")}>
            <Select
              value={draft.accountId || noAccount}
              onValueChange={(id) => set({ accountId: id === noAccount ? "" : id })}
            >
              <SelectTrigger id="series-account" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={noAccount}>{t("No account")}</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <ScheduleFields draft={draft} set={set} />
          <MatchingFields key={initial?.id ?? "new"} draft={draft} set={set} />
        </form>
      )}
    </ResponsiveDialog>
  );
}
