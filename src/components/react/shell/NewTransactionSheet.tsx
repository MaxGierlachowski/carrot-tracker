import { useState } from "react";
import { toast } from "sonner";

import TransactionForm from "@/components/forms/TransactionForm";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { TransactionType } from "@/shared/types";

interface NewTransactionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  type: TransactionType;
  onTypeChange: (type: TransactionType) => void;
}

/** The mobile "New transaction" bottom sheet, around the shared TransactionForm. */
export function NewTransactionSheet({
  open,
  onOpenChange,
  type,
  onTypeChange,
}: NewTransactionSheetProps) {
  // Remount the form for each opening, so it starts empty.
  const [session, setSession] = useState(0);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) setSession((n) => n + 1);
        onOpenChange(next);
      }}
    >
      <SheetContent side="bottom" className="top-11 gap-0">
        <SheetHeader className="pb-2">
          <SheetTitle>New transaction</SheetTitle>
          <SheetDescription className="sr-only">Record an expense or an income.</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2 pb-6">
          <ToggleGroup
            type="single"
            aria-label="Transaction type"
            value={type}
            onValueChange={(value) => value && onTypeChange(value as TransactionType)}
            className="w-full"
          >
            <ToggleGroupItem value="expense">Expense</ToggleGroupItem>
            <ToggleGroupItem value="income">Income</ToggleGroupItem>
          </ToggleGroup>
          <TransactionForm
            key={`${type}-${session}`}
            type={type}
            onCancel={() => onOpenChange(false)}
            onSuccess={() => {
              toast.success(type === "expense" ? "Expense saved" : "Income saved");
              onOpenChange(false);
            }}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
