import { Loader2 } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface EditRecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectMode: (mode: "single" | "series") => void;
  itemType: "expense" | "income";
}

export default function EditRecurringDialog({
  open,
  onOpenChange,
  onSelectMode,
  itemType,
}: EditRecurringDialogProps) {
  const [isLoading, setIsLoading] = useState<"single" | "series" | null>(null);

  const handleSelect = async (mode: "single" | "series") => {
    setIsLoading(mode);
    try {
      onSelectMode(mode);
    } finally {
      setIsLoading(null);
    }
  };

  const disabled = isLoading !== null;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Edit recurring {itemType}</AlertDialogTitle>
          <AlertDialogDescription>
            This {itemType} is part of a recurring series. What would you like to edit?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2 py-2">
          <Button
            variant="outline"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleSelect("single")}
          >
            {isLoading === "single" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Edit this entry only
          </Button>
          <Button
            variant="outline"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleSelect("series")}
          >
            {isLoading === "series" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Edit the series
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={disabled}>Cancel</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
