import { useState } from "react";

import TransactionForm from "@/components/forms/TransactionForm";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { t } from "@/lib/i18n";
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
          <SheetTitle>{t("New transaction")}</SheetTitle>
          <SheetDescription className="sr-only">
            {t("Record an expense or an income.")}
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-2">
          <ToggleGroup
            type="single"
            aria-label={t("Transaction type")}
            value={type}
            onValueChange={(value) => value && onTypeChange(value as TransactionType)}
            className="w-full"
          >
            <ToggleGroupItem value="expense">{t("Expense")}</ToggleGroupItem>
            <ToggleGroupItem value="income">{t("Income")}</ToggleGroupItem>
          </ToggleGroup>
          <TransactionForm
            key={`${type}-${session}`}
            type={type}
            variant="sheet"
            onCancel={() => onOpenChange(false)}
            onSuccess={() => onOpenChange(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}
