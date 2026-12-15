import { useEffect, useState } from "react";

import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { Button } from "@/components/ui/button";

import { ChoiceCards } from "./recurring/ChoiceCards";

type EditMode = "single" | "series";

interface EditRecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMode: (mode: EditMode) => void;
  itemType: "expense" | "income";
}

/** Asks whether an edit applies to one booking of a series or to the series. */
export default function EditRecurringDialog({
  open,
  onOpenChange,
  onSelectMode,
  itemType,
}: EditRecurringDialogProps) {
  const [mode, setMode] = useState<EditMode>("single");
  useEffect(() => {
    if (open) setMode("single");
  }, [open]);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Edit recurring ${itemType}`}
      description="This booking belongs to a series. What should the change apply to?"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => onSelectMode(mode)}>Continue</Button>
        </>
      }
    >
      <ChoiceCards
        label="Apply the change to"
        idPrefix="edit-scope"
        value={mode}
        onChange={setMode}
        choices={[
          { value: "single", title: "Only this booking", hint: "The series stays as it is." },
          {
            value: "series",
            title: "The whole series",
            hint: "Its other bookings change too.",
          },
        ]}
      />
    </ResponsiveDialog>
  );
}
