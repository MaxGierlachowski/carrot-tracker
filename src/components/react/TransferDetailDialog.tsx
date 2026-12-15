import { ArrowRight, Loader2, Unlink2 } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatCurrency, formatDate } from "@/lib/format";
import type { TransferPair } from "@/shared/types";

interface TransferDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pair: TransferPair | null;
  onUnlink: (linkId: string) => void;
}

const expenseCategoryLabels: Record<string, string> = {
  food: "Food & Dining",
  transport: "Transportation",
  shopping: "Shopping",
  bills: "Bills & Utilities",
  entertainment: "Entertainment",
  health: "Health & Fitness",
  other: "Other",
};

export default function TransferDetailDialog({
  open,
  onOpenChange,
  pair,
  onUnlink,
}: TransferDetailDialogProps) {
  const [isUnlinking, setIsUnlinking] = useState(false);

  const handleUnlink = async () => {
    if (!pair?.linkId) return;
    setIsUnlinking(true);
    try {
      const response = await fetch(`/api/transfer-links/${pair.linkId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const result = await response.json();
        console.error("Failed to unlink transfer:", result.error);
        return;
      }
      onUnlink(pair.linkId);
      onOpenChange(false);
    } catch (err) {
      console.error("Error unlinking transfer:", err);
    } finally {
      setIsUnlinking(false);
    }
  };

  if (!pair) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRight className="h-5 w-5 text-muted-foreground" />
            Transfer: {pair.fromAccountName} → {pair.toAccountName}
          </DialogTitle>
          <DialogDescription>
            Consolidated transfer of {formatCurrency(pair.amount)}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border bg-destructive/5 p-3">
              <div className="mb-2 text-xs font-semibold text-destructive uppercase">Expense</div>
              <div className="text-sm font-medium">{pair.expenseDescription}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {formatDate(pair.expenseDate)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                From: {pair.fromAccountName}
              </div>
              <Badge variant="secondary" className="mt-2 text-xs">
                {pair.category in expenseCategoryLabels
                  ? expenseCategoryLabels[pair.category]
                  : pair.category}
              </Badge>
              <div className="mt-2 text-sm font-bold text-destructive">
                -{formatCurrency(pair.amount)}
              </div>
            </div>

            <div className="rounded-lg border bg-green-500/5 p-3">
              <div className="mb-2 text-xs font-semibold text-green-600 uppercase dark:text-green-400">
                Income
              </div>
              <div className="text-sm font-medium">{pair.incomeDescription}</div>
              <div className="mt-1 text-xs text-muted-foreground">
                {formatDate(pair.incomeDate)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">To: {pair.toAccountName}</div>
              <div className="mt-2 text-xs text-muted-foreground">
                Match confidence: {pair.confidence}%
              </div>
              <div className="mt-2 text-sm font-bold text-green-600 dark:text-green-400">
                +{formatCurrency(pair.amount)}
              </div>
            </div>
          </div>

          {pair.linkId && (
            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={handleUnlink}
                disabled={isUnlinking}
                className="gap-1 text-destructive hover:text-destructive"
              >
                {isUnlinking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Unlink2 className="h-4 w-4" />
                )}
                Unlink transactions
              </Button>
            </div>
          )}

          {!pair.linkId && (
            <p className="text-center text-xs text-muted-foreground">
              Auto-detected transfer. Save it to keep it linked across refreshes.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
