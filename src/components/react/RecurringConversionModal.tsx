import { Calendar, Loader2, Plus, Repeat, Search, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

interface Transaction {
  id: number;
  type: "expense" | "income";
  amount: number;
  description: string;
  category: string;
  transaction_date: string;
  recurring_id: number | null;
  account_id: number | null;
}

interface RecurringConversionModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  sourceTransaction: Transaction | null;
  trackerId?: number;
}

const frequencyOptions = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

export default function RecurringConversionModal({
  open,
  onOpenChange,
  onSuccess,
  sourceTransaction,
  trackerId,
}: RecurringConversionModalProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isDetecting, setIsDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [similarTransactions, setSimilarTransactions] = useState<Transaction[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  // Form state
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState("monthly");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Transaction[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Reset state when modal opens/closes
  useEffect(() => {
    if (open && sourceTransaction) {
      setName(sourceTransaction.description);
      setStartDate(sourceTransaction.transaction_date);
      setEndDate("");
      setFrequency("monthly");
      setError(null);
      setSelectedIds(new Set());
      detectSimilarTransactions();
    } else {
      setSimilarTransactions([]);
      setSelectedIds(new Set());
    }
  }, [open, sourceTransaction]);

  const detectSimilarTransactions = useCallback(async () => {
    if (!sourceTransaction) return;

    setIsDetecting(true);
    try {
      const response = await fetch("/api/recurring/detect-similar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: sourceTransaction.id }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Failed to detect similar transactions");
        return;
      }

      setSimilarTransactions(result.data.similar || []);
      // Auto-select all similar transactions
      setSelectedIds(new Set(result.data.similar.map((t: Transaction) => t.id)));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsDetecting(false);
    }
  }, [sourceTransaction]);

  const handleToggleTransaction = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSearch = async () => {
    if (!searchQuery.trim() || !trackerId) return;

    setIsSearching(true);
    try {
      const excludeIds = [
        sourceTransaction.id,
        ...similarTransactions.map((t) => t.id),
        ...Array.from(selectedIds),
      ];

      const response = await fetch("/api/recurring/search-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: searchQuery.trim(),
          type: sourceTransaction?.type,
          trackerId,
          excludeIds,
        }),
      });

      const result = await response.json();
      if (response.ok) {
        setSearchResults(result.data || []);
      }
    } catch {
      // silently fail
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddSearchResult = (transaction: Transaction) => {
    setSimilarTransactions((prev) => [transaction, ...prev]);
    setSelectedIds((prev) => new Set(prev).add(transaction.id));
    setSearchResults((prev) => prev.filter((t) => t.id !== transaction.id));
  };

  const handleSelectAll = () => {
    if (selectedIds.size === similarTransactions.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(similarTransactions.map((t) => t.id)));
    }
  };

  const handleSubmit = async () => {
    if (!sourceTransaction) return;

    // Validation
    if (!name.trim()) {
      setError("Name is required");
      return;
    }

    if (!startDate) {
      setError("Start date is required");
      return;
    }

    if (!trackerId) {
      setError("Tracker ID is required");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const transactionIds = [sourceTransaction.id, ...Array.from(selectedIds)];

      const response = await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          amount: Math.abs(sourceTransaction.amount),
          type: sourceTransaction.type,
          frequency,
          start_date: startDate,
          end_date: endDate || null,
          transaction_ids: transactionIds,
          category: sourceTransaction.category,
          tracker_id: trackerId,
          account_id: sourceTransaction.account_id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Failed to create recurring series");
        return;
      }

      onSuccess();
      onOpenChange(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR",
    }).format(Math.abs(amount));
  };

  if (!sourceTransaction) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Repeat className="h-5 w-5" />
            Convert to Recurring
          </DialogTitle>
          <DialogDescription>
            Create a recurring series from this transaction and link similar transactions.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="bg-destructive/10 border-destructive/20 text-destructive mb-4 rounded-md border px-4 py-3 text-sm">
            {error}
          </div>
        )}

        <div className="space-y-6 py-4">
          {/* Source Transaction Info */}
          <div className="bg-muted/50 rounded-lg border p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-muted-foreground text-sm font-medium">Source Transaction</span>
              <Badge variant={sourceTransaction.type === "expense" ? "destructive" : "default"}>
                {sourceTransaction.type === "expense" ? "Expense" : "Income"}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium">{sourceTransaction.description}</p>
                <p className="text-muted-foreground text-sm">
                  {formatDate(sourceTransaction.transaction_date)}
                </p>
              </div>
              <span
                className={cn(
                  "font-semibold",
                  sourceTransaction.type === "expense"
                    ? "text-red-600 dark:text-red-400"
                    : "text-green-600 dark:text-green-400",
                )}
              >
                {sourceTransaction.type === "expense" ? "-" : "+"}
                {formatAmount(sourceTransaction.amount)}
              </span>
            </div>
          </div>

          {/* Form Fields */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="name">Series Name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Netflix Subscription"
              />
            </div>

            <div>
              <Label htmlFor="frequency">Frequency</Label>
              <Select value={frequency} onValueChange={setFrequency}>
                <SelectTrigger id="frequency">
                  <SelectValue placeholder="Select frequency" />
                </SelectTrigger>
                <SelectContent>
                  {frequencyOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="startDate">Start Date</Label>
                <div className="relative">
                  <Calendar className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
                  <Input
                    id="startDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="endDate">End Date (Optional)</Label>
                <div className="relative">
                  <Calendar className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
                  <Input
                    id="endDate"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Similar Transactions */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-medium">
                Similar Transactions
                {isDetecting && <Loader2 className="ml-2 inline h-3 w-3 animate-spin" />}
              </h4>
              {similarTransactions.length > 0 && (
                <Button variant="ghost" size="sm" onClick={handleSelectAll}>
                  {selectedIds.size === similarTransactions.length ? "Deselect All" : "Select All"}
                </Button>
              )}
            </div>

            {isDetecting ? (
              <div className="text-muted-foreground py-8 text-center">
                <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin" />
                <p>Detecting similar transactions...</p>
              </div>
            ) : similarTransactions.length === 0 && !isSearchOpen ? (
              <div className="text-muted-foreground rounded-lg border py-6 text-center">
                <p>No similar transactions found.</p>
                <p className="mt-1 text-sm">Only the source transaction will be linked.</p>
              </div>
            ) : (
              <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border p-2">
                {similarTransactions.map((transaction) => (
                  <div
                    key={transaction.id}
                    className={cn(
                      "flex items-center gap-3 rounded-md p-2 transition-colors",
                      selectedIds.has(transaction.id) && "bg-primary/5",
                    )}
                  >
                    <Checkbox
                      checked={selectedIds.has(transaction.id)}
                      onCheckedChange={() => handleToggleTransaction(transaction.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{transaction.description}</p>
                      <p className="text-muted-foreground text-xs">
                        {formatDate(transaction.transaction_date)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-medium",
                        transaction.type === "expense"
                          ? "text-red-600 dark:text-red-400"
                          : "text-green-600 dark:text-green-400",
                      )}
                    >
                      {transaction.type === "expense" ? "-" : "+"}
                      {formatAmount(transaction.amount)}
                    </span>
                  </div>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2 w-full gap-1"
                  onClick={() => {
                    setIsSearchOpen(true);
                    setSearchQuery("");
                    setSearchResults([]);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add Transaction
                </Button>
              </div>
            )}

            {isSearchOpen && (
              <div className="mt-3 space-y-2 rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="text-muted-foreground absolute top-2.5 left-2.5 h-4 w-4" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSearch();
                      }}
                      placeholder="Search by description or amount..."
                      className="pl-9"
                      autoFocus
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={handleSearch}
                    disabled={isSearching || !searchQuery.trim()}
                  >
                    {isSearching ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    onClick={() => setIsSearchOpen(false)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {searchResults.length > 0 && (
                  <div className="max-h-40 space-y-1 overflow-y-auto">
                    {searchResults.map((t) => (
                      <div
                        key={t.id}
                        className="hover:bg-accent/50 flex cursor-pointer items-center justify-between gap-2 rounded-md p-2"
                        onClick={() => handleAddSearchResult(t)}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{t.description}</p>
                          <p className="text-muted-foreground text-xs">
                            {formatDate(t.transaction_date)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 text-sm font-medium",
                            t.type === "expense"
                              ? "text-red-600 dark:text-red-400"
                              : "text-green-600 dark:text-green-400",
                          )}
                        >
                          {t.type === "expense" ? "-" : "+"}
                          {formatAmount(t.amount)}
                        </span>
                        <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0">
                          <Plus className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {!isSearching && searchQuery && searchResults.length === 0 && (
                  <p className="text-muted-foreground py-2 text-center text-xs">
                    No matching transactions found.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={isLoading || isDetecting}>
            {isLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                <Repeat className="mr-2 h-4 w-4" />
                Create Recurring Series
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
