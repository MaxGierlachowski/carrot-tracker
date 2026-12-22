import { useId, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useApi } from "@/hooks/useApi";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import type { MerchantBackfillStatus } from "@/shared/types";

interface DangerZoneProps {
  trackerName: string;
}

interface ClearResult {
  transactionsDeleted: number;
  seriesDeleted: number;
}

const row = "flex flex-col gap-3 border-t px-5 py-4 text-sm sm:flex-row sm:items-center sm:gap-4";

/** Admin: delete every booking (typed confirmation), and why the owner cannot leave. */
export function DangerZone({ trackerName }: DangerZoneProps) {
  const titleId = useId();
  // The backfill status already counts the tracker's bookings.
  const { data: counts, refetch } = useApi<MerchantBackfillStatus>("/api/admin/backfill-merchants");
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim() === trackerName.trim();

  const clear = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!matches) return;
    setIsDeleting(true);
    setError(null);
    try {
      const r = await api.post<ClearResult>("/api/admin/clear-data");
      toast.success(
        t("{bookings} bookings and {series} series deleted from {trackerName}", {
          bookings: r.transactionsDeleted,
          series: r.seriesDeleted,
          trackerName,
        }),
      );
      emit("transactions-changed");
      emit("recurring-changed");
      setIsOpen(false);
      void refetch();
    } catch (err) {
      setError(errorMessage(err, t("Nothing was deleted.")));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden rounded-xl border-[1.5px] border-[color-mix(in_oklch,var(--expense)_45%,transparent)] bg-card"
    >
      <div className="px-5 py-4">
        <h2 id={titleId} className="text-base font-semibold text-expense">
          {t("Danger zone")}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {t("These actions cannot be undone. You will be asked to type the tracker name.")}
        </p>
      </div>
      <div className={row}>
        <div className="flex-1">
          <p className="font-medium">{t("Delete all transactions")}</p>
          <p className="text-muted-foreground">
            {counts
              ? t(
                  "Removes {count} bookings and all recurring series in {trackerName}. Accounts and categories stay.",
                  { count: counts.total.toLocaleString("de-DE"), trackerName },
                )
              : t(
                  "Removes every booking and all recurring series in {trackerName}. Accounts and categories stay.",
                  { trackerName },
                )}
          </p>
        </div>
        <Button
          variant="destructive"
          onClick={() => {
            setTyped("");
            setError(null);
            setIsOpen(true);
          }}
        >
          {t("Delete transactions…")}
        </Button>
      </div>
      <div className={row}>
        <div className="flex-1">
          <p className="font-medium">{t("Leave tracker")}</p>
          <p className="text-muted-foreground">
            {t("The owner cannot leave. Remove the other members first, or keep the tracker.")}
          </p>
        </div>
        <Button variant="outline" disabled>
          {t("Leave {trackerName}", { trackerName })}
        </Button>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <form onSubmit={clear} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>{t("Delete all transactions?")}</DialogTitle>
              <DialogDescription>
                {t(
                  "Every booking and recurring series in {trackerName} is deleted for every member. This cannot be undone.",
                  { trackerName },
                )}
              </DialogDescription>
            </DialogHeader>
            <Field
              id="confirm-tracker-name"
              label={t("Type “{trackerName}” to confirm", { trackerName })}
              error={error}
            >
              <Input
                id="confirm-tracker-name"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "confirm-tracker-name-hint" : undefined}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>
                {t("Cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={!matches || isDeleting}>
                {isDeleting ? t("Deleting…") : t("Delete transactions")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
