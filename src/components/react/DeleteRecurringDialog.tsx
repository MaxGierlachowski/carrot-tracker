"use client";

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
import { Loader2 } from "lucide-react";
import { useState } from "react";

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
  const [loading, setLoading] = useState<DeleteMode | null>(null);

  const handleConfirm = async (mode: DeleteMode) => {
    setLoading(mode);
    try {
      await onConfirm(mode);
    } finally {
      setLoading(null);
      onOpenChange(false);
    }
  };

  const disabled = loading !== null;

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
            {loading === "single" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete this entry only
          </Button>
          <Button
            variant="outline"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleConfirm("future")}
          >
            {loading === "future" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Delete this and all future entries
          </Button>
          <Button
            variant="destructive"
            className="justify-start"
            disabled={disabled}
            onClick={() => handleConfirm("all")}
          >
            {loading === "all" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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
