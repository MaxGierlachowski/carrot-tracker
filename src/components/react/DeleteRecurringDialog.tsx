import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";

import { ChoiceCards } from "./recurring/ChoiceCards";

export type DeleteMode = "single" | "all" | "future";

interface DeleteRecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (mode: DeleteMode) => Promise<void>;
  itemType: "expense" | "income";
}

/** Asks how much of a series to delete with this booking. */
export default function DeleteRecurringDialog({
  open,
  onOpenChange,
  onConfirm,
  itemType,
}: DeleteRecurringDialogProps) {
  const [mode, setMode] = useState<DeleteMode>("single");
  const [isBusy, setIsBusy] = useState(false);
  useEffect(() => {
    if (open) setMode("single");
  }, [open]);

  const confirm = async () => {
    setIsBusy(true);
    try {
      await onConfirm(mode);
    } finally {
      setIsBusy(false);
      onOpenChange(false);
    }
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Delete recurring ${itemType}`}
      description="This booking belongs to a series. What should be deleted?"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isBusy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={confirm} disabled={isBusy}>
            {isBusy && <Loader2 className="animate-spin" />}
            Delete
          </Button>
        </>
      }
    >
      <ChoiceCards
        label="Delete"
        idPrefix="delete-scope"
        value={mode}
        onChange={setMode}
        choices={[
          { value: "single", title: "Only this booking", hint: "The series goes on." },
          {
            value: "future",
            title: "This and all later bookings",
            hint: "The series ends before this booking.",
          },
          {
            value: "all",
            title: "Every booking of the series",
            hint: "The series and all its bookings are removed.",
          },
        ]}
      />
    </ResponsiveDialog>
  );
}
