import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage } from "@/lib/api-client";
import { formatCurrency } from "@/lib/format";
import { scheduleLabel } from "@/lib/recurring/summary";
import type { Id, RecurringTemplate } from "@/shared/types";

interface SeriesPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  /** The series one can pick. */
  options: RecurringTemplate[];
  isLoading?: boolean;
  onConfirm: (seriesId: Id) => Promise<void>;
}

/** Asks which series to use: to merge into, or to add a booking to. */
export function SeriesPickerDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  options,
  isLoading = false,
  onConfirm,
}: SeriesPickerDialogProps) {
  const [seriesId, setSeriesId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setSeriesId("");
    setError(null);
  }, [open]);

  const sorted = [...options].sort((a, b) => a.description.localeCompare(b.description));

  const confirm = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await onConfirm(seriesId);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, "The change did not go through"));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={!seriesId || isBusy}>
            {isBusy && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorState message={error} />}
        <Field id="series-picker" label="Series">
          <Select value={seriesId} onValueChange={setSeriesId} disabled={isLoading}>
            <SelectTrigger id="series-picker" className="w-full">
              <SelectValue placeholder={isLoading ? "Loading series" : "Choose a series"} />
            </SelectTrigger>
            <SelectContent>
              {sorted.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.description}
                  <span className="text-muted-foreground">
                    {formatCurrency(s.amount)} · {scheduleLabel(s)}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {!isLoading && sorted.length === 0 && (
          <p className="text-sm text-muted-foreground">No other series of this kind yet.</p>
        )}
      </div>
    </ResponsiveDialog>
  );
}
