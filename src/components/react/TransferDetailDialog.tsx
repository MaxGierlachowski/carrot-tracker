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

interface TransferPair {
  expenseId: number;
  incomeId: number;
  amount: number;
  fromAccountId: number;
  toAccountId: number;
  fromAccountName: string;
  toAccountName: string;
  expenseDate: string;
  incomeDate: string;
  expenseDescription: string;
  incomeDescription: string;
  confidence: number;
  category: string;
  linkId: number | null;
}

interface TransferDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pair: TransferPair | null;
  onUnlink: (linkId: number) => void;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(Math.abs(value));
}

function formatDate(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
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
            <ArrowRight className="text-muted-foreground h-5 w-5" />
            Transfer: {pair.fromAccountName} → {pair.toAccountName}
          </DialogTitle>
          <DialogDescription>
            Consolidated transfer of {formatCurrency(pair.amount)}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-destructive/5 rounded-lg border p-3">
              <div className="text-destructive mb-2 text-xs font-semibold uppercase">Expense</div>
              <div className="text-sm font-medium">{pair.expenseDescription}</div>
              <div className="text-muted-foreground mt-1 text-xs">
                {formatDate(pair.expenseDate)}
              </div>
              <div className="text-muted-foreground mt-0.5 text-xs">
                From: {pair.fromAccountName}
              </div>
              <Badge variant="secondary" className="mt-2 text-xs">
                {pair.category in expenseCategoryLabels
                  ? expenseCategoryLabels[pair.category]
                  : pair.category}
              </Badge>
              <div className="text-destructive mt-2 text-sm font-bold">
                -{formatCurrency(pair.amount)}
              </div>
            </div>

            <div className="rounded-lg border bg-green-500/5 p-3">
              <div className="mb-2 text-xs font-semibold text-green-600 uppercase dark:text-green-400">
                Income
              </div>
              <div className="text-sm font-medium">{pair.incomeDescription}</div>
              <div className="text-muted-foreground mt-1 text-xs">
                {formatDate(pair.incomeDate)}
              </div>
              <div className="text-muted-foreground mt-0.5 text-xs">To: {pair.toAccountName}</div>
              <div className="text-muted-foreground mt-2 text-xs">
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
                className="text-destructive hover:text-destructive gap-1"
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
            <p className="text-muted-foreground text-center text-xs">
              Auto-detected transfer. Save it to keep it linked across refreshes.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
