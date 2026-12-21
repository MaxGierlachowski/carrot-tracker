import { toast } from "sonner";

import { SeriesPickerDialog } from "@/components/react/recurring/SeriesPickerDialog";
import { useRecurringSeries } from "@/hooks/useRecurring";
import { api } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { t } from "@/lib/i18n";
import type { Transaction } from "@/shared/types";

interface AssignSeriesDialogProps {
  transaction: Transaction;
  onOpenChange: (open: boolean) => void;
}

/** Adds a booking the matcher missed to an existing series, or moves it to another one. */
export function AssignSeriesDialog({ transaction, onOpenChange }: AssignSeriesDialogProps) {
  const { series, isLoading } = useRecurringSeries();
  const options = series.filter(
    (s) => s.type === transaction.type && s.id !== transaction.recurringId,
  );

  return (
    <SeriesPickerDialog
      open
      onOpenChange={onOpenChange}
      title={t("Add {description} to a series", { description: transaction.description })}
      description={t(
        "The booking counts as that series' payment for its date, and bookings under this name are recognised from now on.",
      )}
      confirmLabel={t("Add to series")}
      options={options}
      isLoading={isLoading}
      onConfirm={async (seriesId) => {
        await api.post(`/api/recurring/${seriesId}/assign`, { transactionId: transaction.id });
        emit("transactions-changed");
        emit("recurring-changed");
        const name = series.find((s) => s.id === seriesId)?.description ?? t("the series");
        toast.success(t("Added to {name}", { name }));
      }}
    />
  );
}
