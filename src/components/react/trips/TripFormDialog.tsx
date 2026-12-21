import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import type { Trip } from "@/shared/types";

interface TripFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edits this trip; without it the dialog creates one. */
  trip?: Trip;
  onSaved: (trip: Trip) => void;
  /** Shows a Delete button (edit only). */
  onDeleted?: () => void;
}

interface Form {
  title: string;
  description: string;
  coverPhotoUrl: string;
  startDate: string;
  endDate: string;
}

const formOf = (trip?: Trip): Form => ({
  title: trip?.title ?? "",
  description: trip?.description ?? "",
  coverPhotoUrl: trip?.coverPhotoUrl ?? "",
  startDate: trip?.startDate ?? "",
  endDate: trip?.endDate ?? "",
});

/** Create or edit a trip; editing can also delete it. */
export function TripFormDialog({
  open,
  onOpenChange,
  trip,
  onSaved,
  onDeleted,
}: TripFormDialogProps) {
  const [form, setForm] = useState<Form>(formOf(trip));
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { confirm, dialogProps } = useConfirm();

  useEffect(() => {
    if (!open) return;
    setForm(formOf(trip));
    setError(null);
  }, [open, trip]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError(t("Give the trip a name."));
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      return setError(t("The trip cannot end before it starts."));
    }
    setIsBusy(true);
    setError(null);
    const body = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      coverPhotoUrl: form.coverPhotoUrl.trim() || null,
      startDate: form.startDate || null,
      endDate: form.endDate || form.startDate || null,
    };
    try {
      const saved = trip
        ? await api.patch<Trip>(`/api/trips/${trip.id}`, body)
        : await api.post<Trip>("/api/trips", body);
      emit("transactions-changed");
      toast.success(trip ? t("Trip saved") : t("{title} created", { title: saved.title }));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t("Could not save the trip")));
    } finally {
      setIsBusy(false);
    }
  };

  const remove = async () => {
    if (!trip) return;
    const ok = await confirm({
      title: t("Delete {title}?", { title: trip.title }),
      description: t(
        "Its bookings are kept; only the trip is removed for everyone in the tracker.",
      ),
      confirmLabel: t("Delete trip"),
      destructive: true,
    });
    if (!ok) return;
    setIsBusy(true);
    try {
      await api.delete(`/api/trips/${trip.id}`);
      toast.success(t("{title} deleted", { title: trip.title }));
      onDeleted?.();
    } catch (err) {
      setError(errorMessage(err, t("Could not delete the trip")));
      setIsBusy(false);
    }
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={trip ? t("Edit trip") : t("New trip")}
        description={t("Everyone in this tracker sees the trip and its bookings.")}
        footer={
          <>
            {trip && onDeleted && (
              <Button
                variant="ghost"
                className="text-expense sm:mr-auto"
                onClick={remove}
                disabled={isBusy}
              >
                <Trash2 />
                {t("Delete trip")}
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
              {t("Cancel")}
            </Button>
            <Button type="submit" form="trip-form" disabled={isBusy}>
              {isBusy && <Loader2 className="animate-spin" />}
              {trip ? t("Save changes") : t("Create trip")}
            </Button>
          </>
        }
      >
        <form id="trip-form" onSubmit={save} className="flex flex-col gap-4" noValidate>
          {error && <ErrorState title={t("Check the trip")} message={error} />}
          <Field id="trip-title" label={t("Name")}>
            <Input
              id="trip-title"
              value={form.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder={t("e.g. Berlin Weekend")}
            />
          </Field>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field id="trip-start" label={t("Starts")}>
              <Input
                id="trip-start"
                type="date"
                value={form.startDate}
                onChange={(e) => set({ startDate: e.target.value })}
              />
            </Field>
            <Field id="trip-end" label={t("Ends")}>
              <Input
                id="trip-end"
                type="date"
                value={form.endDate}
                min={form.startDate || undefined}
                onChange={(e) => set({ endDate: e.target.value })}
              />
            </Field>
          </div>
          <Field id="trip-description" label={t("Note (optional)")}>
            <Textarea
              id="trip-description"
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
              placeholder={t("e.g. Christmas markets and the Philharmonie")}
              rows={2}
            />
          </Field>
          <Field
            id="trip-cover"
            label={t("Cover photo link (optional)")}
            hint={t("A link to an image, shown on the trip card.")}
          >
            <Input
              id="trip-cover"
              type="url"
              value={form.coverPhotoUrl}
              onChange={(e) => set({ coverPhotoUrl: e.target.value })}
              placeholder={t("https://")}
              aria-describedby="trip-cover-hint"
            />
          </Field>
        </form>
      </ResponsiveDialog>
      <ConfirmDialog {...dialogProps} />
    </>
  );
}
