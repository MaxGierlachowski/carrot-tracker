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

export type DeleteMode = "single" | "all" | "future";

interface DeleteRecurringDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (mode: DeleteMode) => Promise<void>;
  itemType: "expense" | "income";
}

export default function DeleteRecurringDialog({
  open,
  onOpenChange,
  onConfirm,
  itemType,
}: DeleteRecurringDialogProps) {
  const [isLoading, setIsLoading] = useState<DeleteMode | null>(null);

  const handleConfirm = async (mode: DeleteMode) => {
    setIsLoading(mode);
    try {
      await onConfirm(mode);
    } finally {
      setIsLoading(null);
      onOpenChange(false);
    }
  };

  const disabled = isLoading !== null;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete recurring {itemType}</AlertDialogTitle>
          <AlertDialogDescription>
            This {itemType} is part of a recurring series. How would you like to delete it?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2 py-2">
          <Button
            variant="outline"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleConfirm("single")}
          >
            {isLoading === "single" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete this entry only
          </Button>
          <Button
            variant="outline"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleConfirm("future")}
          >
            {isLoading === "future" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete this and all future entries
          </Button>
          <Button
            variant="destructive"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleConfirm("all")}
          >
            {isLoading === "all" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete all entries in this series
          </Button>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={disabled}>Cancel</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
