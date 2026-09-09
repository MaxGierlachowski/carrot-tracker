import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Link,
  Loader2,
  Pencil,
  Repeat,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

interface Transaction {
  id: number;
  description: string;
  amount: number;
  expense_date?: string;
  income_date?: string;
  category: string;
  created_at: string;
}

interface RecurringSeries {
  id: number;
  description: string;
  amount: number;
  category: string;
  frequency: string;
  start_date: string;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  type: "expense" | "income";
  transactions?: Transaction[];
}

type FilterType = "all" | "expenses" | "incomes";

const frequencyLabels: Record<string, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

const expenseCategoryLabels: Record<string, string> = {
  food: "Food & Dining",
  transport: "Transportation",
  shopping: "Shopping",
  bills: "Bills & Utilities",
  entertainment: "Entertainment",
  health: "Health & Fitness",
  other: "Other",
};

const incomeCategoryLabels: Record<string, string> = {
  salary: "Salary",
  freelance: "Freelance",
  investment: "Investment",
  rental: "Rental",
  business: "Business",
  gift: "Gift",
  refund: "Refund",
  other: "Other",
};

export default function RecurringSeriesList() {
  const [series, setSeries] = useState<RecurringSeries[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Edit state
  const [editingSeries, setEditingSeries] = useState<RecurringSeries | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete state
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchSeries = useCallback(async () => {
    try {
      const response = await fetch("/api/recurring");
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Failed to fetch recurring series");
        return;
      }

      // Combine expenses and incomes with type labels
      const allSeries: RecurringSeries[] = [
        ...(result.data.expenses || []).map((s: RecurringSeries) => ({
          ...s,
          type: "expense" as const,
        })),
        ...(result.data.incomes || []).map((s: RecurringSeries) => ({
          ...s,
          type: "income" as const,
        })),
      ];

      // Sort by created_at desc
      allSeries.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      setSeries(allSeries);
      setError(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSeries();
  }, [fetchSeries]);

  const fetchSeriesDetails = async (id: number, _type: "expense" | "income") => {
    try {
      const response = await fetch(`/api/recurring/${id}`);
      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Failed to fetch series details");
        return;
      }

      setSeries((prev) =>
        prev.map((s) => (s.id === id ? { ...s, transactions: result.data.transactions || [] } : s)),
      );
    } catch {
      setError("Network error. Please try again.");
    }
  };

  const handleToggleExpand = (id: number, type: "expense" | "income") => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      // Fetch details if not already loaded
      const s = series.find((item) => item.id === id);
      if (s && !s.transactions) {
        fetchSeriesDetails(id, type);
      }
    }
  };

  const handleEditClick = (s: RecurringSeries) => {
    setEditingSeries(s);
    setEditError(null);
    setIsEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingSeries) return;

    setIsSaving(true);
    setEditError(null);

    try {
      const response = await fetch(`/api/recurring/${editingSeries.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editingSeries.description,
          frequency: editingSeries.frequency,
          end_date: editingSeries.end_date,
          type: editingSeries.type,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setEditError(result.error || "Failed to update series");
        return;
      }

      setSeries((prev) =>
        prev.map((s) =>
          s.id === editingSeries.id ? { ...s, ...result.data, type: editingSeries.type } : s,
        ),
      );
      setIsEditDialogOpen(false);
      setEditingSeries(null);
    } catch {
      setEditError("Network error. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, _type: "expense" | "income") => {
    if (
      !confirm(
        "Are you sure you want to delete this recurring series? Linked transactions will be unlinked but not deleted.",
      )
    ) {
      return;
    }

    setDeletingId(id);
    try {
      const response = await fetch(`/api/recurring/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const result = await response.json();
        setError(result.error || "Failed to delete series");
        return;
      }

      setSeries((prev) => prev.filter((s) => s.id !== id));
      if (expandedId === id) {
        setExpandedId(null);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "No end date";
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

  const getCategoryLabel = (category: string, type: "expense" | "income") => {
    if (type === "expense") {
      return expenseCategoryLabels[category] || category;
    }
    return incomeCategoryLabels[category] || category;
  };

  // Filter series based on type and search query
  const filteredSeries = series.filter((s) => {
    const matchesType = filter === "all" || s.type === filter.slice(0, -1);
    const matchesSearch =
      searchQuery === "" ||
      s.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recurring Series</CardTitle>
            <CardDescription>Manage your recurring expenses and income</CardDescription>
          </div>
          <Tabs value={filter} onValueChange={(value) => setFilter(value as FilterType)}>
            <TabsList className="h-8">
              <TabsTrigger value="all" className="px-3 text-xs">
                All
              </TabsTrigger>
              <TabsTrigger value="expenses" className="px-3 text-xs">
                Expenses
              </TabsTrigger>
              <TabsTrigger value="incomes" className="px-3 text-xs">
                Incomes
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent>
          {/* Search */}
          <div className="relative mb-4">
            <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
            <Input
              placeholder="Search recurring series..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pr-10 pl-10"
            />
            {searchQuery && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute top-1 right-1 h-7 w-7"
                onClick={() => setSearchQuery("")}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
              <span className="text-muted-foreground ml-2">Loading series...</span>
            </div>
          ) : error ? (
            <div className="bg-destructive/10 border-destructive/20 text-destructive rounded-md border px-4 py-3 text-sm">
              {error}
            </div>
          ) : filteredSeries.length === 0 ? (
            <div className="text-muted-foreground py-12 text-center">
              <Repeat className="mx-auto mb-4 h-12 w-12 opacity-20" />
              <p className="text-lg font-medium">
                {searchQuery ? "No matches found" : "No recurring series yet"}
              </p>
              <p className="mt-1 text-sm">
                {searchQuery
                  ? "Try adjusting your search terms."
                  : "Convert transactions to recurring from the transactions page."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSeries.map((s) => (
                <div
                  key={`${s.type}-${s.id}`}
                  className={cn(
                    "rounded-lg border transition-all",
                    expandedId === s.id && "border-primary/50",
                  )}
                >
                  {/* Main row */}
                  <div
                    className="hover:bg-muted/50 flex cursor-pointer items-center gap-4 p-4"
                    onClick={() => handleToggleExpand(s.id, s.type)}
                  >
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground shrink-0 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleExpand(s.id, s.type);
                      }}
                    >
                      {expandedId === s.id ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{s.description}</p>
                        <Badge
                          variant={s.type === "expense" ? "destructive" : "default"}
                          className="text-xs"
                        >
                          {s.type === "expense" ? "Expense" : "Income"}
                        </Badge>
                      </div>
                      <div className="text-muted-foreground mt-1 flex items-center gap-2 text-sm">
                        <Badge variant="secondary" className="text-xs">
                          {getCategoryLabel(s.category, s.type)}
                        </Badge>
                        <span className="flex items-center gap-1">
                          <Repeat className="h-3 w-3" />
                          {frequencyLabels[s.frequency] || s.frequency}
                        </span>
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(s.start_date)} - {formatDate(s.end_date)}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={cn(
                          "font-semibold",
                          s.type === "expense"
                            ? "text-red-600 dark:text-red-400"
                            : "text-green-600 dark:text-green-400",
                        )}
                      >
                        {s.type === "expense" ? "-" : "+"}
                        {formatAmount(s.amount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-primary h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditClick(s);
                        }}
                        aria-label={`Edit ${s.description}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(s.id, s.type);
                        }}
                        disabled={deletingId === s.id}
                        aria-label={`Delete ${s.description}`}
                      >
                        {deletingId === s.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {/* Expanded details */}
                  {expandedId === s.id && (
                    <div className="bg-muted/30 border-t px-4 py-4">
                      <h4 className="mb-3 flex items-center gap-2 text-sm font-medium">
                        <Link className="h-4 w-4" />
                        Linked Transactions ({s.transactions?.length || 0})
                      </h4>
                      {s.transactions === undefined ? (
                        <div className="text-muted-foreground flex items-center gap-2 text-sm">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Loading transactions...
                        </div>
                      ) : s.transactions.length === 0 ? (
                        <p className="text-muted-foreground text-sm">No linked transactions.</p>
                      ) : (
                        <div className="space-y-2">
                          {s.transactions.map((t) => (
                            <div
                              key={t.id}
                              className="bg-background flex items-center justify-between rounded px-3 py-2 text-sm"
                            >
                              <div>
                                <p className="font-medium">{t.description}</p>
                                <p className="text-muted-foreground text-xs">
                                  {formatDate(t.expense_date || t.income_date || "")}
                                </p>
                              </div>
                              <span className="font-medium">{formatAmount(t.amount)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Recurring Series</DialogTitle>
            <DialogDescription>Update the details of this recurring series.</DialogDescription>
          </DialogHeader>

          {editError && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive mb-4 rounded-md border px-4 py-3 text-sm">
              {editError}
            </div>
          )}

          {editingSeries && (
            <div className="space-y-4 py-4">
              <div>
                <Label htmlFor="edit-name">Name</Label>
                <Input
                  id="edit-name"
                  value={editingSeries.description}
                  onChange={(e) =>
                    setEditingSeries({ ...editingSeries, description: e.target.value })
                  }
                />
              </div>

              <div>
                <Label htmlFor="edit-frequency">Frequency</Label>
                <Select
                  value={editingSeries.frequency}
                  onValueChange={(value) =>
                    setEditingSeries({ ...editingSeries, frequency: value })
                  }
                >
                  <SelectTrigger id="edit-frequency">
                    <SelectValue placeholder="Select frequency" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(frequencyLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="edit-end-date">End Date (Optional)</Label>
                <Input
                  id="edit-end-date"
                  type="date"
                  value={editingSeries.end_date || ""}
                  onChange={(e) =>
                    setEditingSeries({
                      ...editingSeries,
                      end_date: e.target.value || null,
                    })
                  }
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEditDialogOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
