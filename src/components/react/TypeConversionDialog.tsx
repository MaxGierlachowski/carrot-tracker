import { AlertTriangle, Loader2 } from "lucide-react";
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
import { formatDate } from "@/lib/format";

interface TypeConversionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  fromType: "one-time" | "recurring";
  toType: "one-time" | "recurring";
  itemType: "expense" | "income";
  date?: string;
}

export default function TypeConversionDialog({
  open,
  onOpenChange,
  onConfirm,
  fromType,
  toType,
  itemType,
  date,
}: TypeConversionDialogProps) {
  const [isConfirming, setIsConfirming] = useState(false);

  const handleConfirm = async () => {
    setIsConfirming(true);
    try {
      onConfirm();
    } finally {
      setIsConfirming(false);
    }
  };

  const getMessage = () => {
    if (fromType === "one-time" && toType === "recurring") {
      return `This will convert this ${itemType} to a recurring series starting from ${date ? formatDate(date) : "today"}. Are you sure?`;
    }
    if (fromType === "recurring" && toType === "one-time") {
      return `This will detach this entry from the recurring series and make it a one-time ${itemType}. The series will continue without this entry. Are you sure?`;
    }
    return "";
  };

  const getTitle = () => {
    if (fromType === "one-time" && toType === "recurring") {
      return `Convert to recurring ${itemType}?`;
    }
    if (fromType === "recurring" && toType === "one-time") {
      return `Convert to one-time ${itemType}?`;
    }
    return "Confirm changes";
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            <AlertDialogTitle>{getTitle()}</AlertDialogTitle>
          </div>
          <AlertDialogDescription>{getMessage()}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isConfirming}>Cancel</AlertDialogCancel>
          <Button variant="default" onClick={handleConfirm} disabled={isConfirming}>
            {isConfirming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Confirm
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
