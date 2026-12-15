import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Link,
  Loader2,
  Pencil,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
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
import { useCategories } from "@/hooks/useCategories";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatCurrency, formatDate, toDateString } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  Account,
  Frequency,
  RecurringTemplate,
  Transaction,
  TransactionType,
} from "@/shared/types";

/** A series plus the occurrences it has produced. */
type RecurringSeries = RecurringTemplate & { transactions?: Transaction[] };

type FilterType = "all" | "expenses" | "incomes";

/** Everything the create/edit dialog can change, as strings the inputs bind to. */
interface SeriesDraft {
  /** The series being edited, or null when creating a new one. */
  id: string | null;
  type: TransactionType;
  description: string;
  amount: string;
  category: string;
  frequency: Frequency;
  startDate: string;
  endDate: string;
  accountId: string;
}

const frequencyLabels: Record<Frequency, string> = {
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

const emptyDraft = (type: TransactionType = "expense"): SeriesDraft => ({
  id: null,
  type,
  description: "",
  amount: "",
  category: "",
  frequency: "monthly",
  startDate: toDateString(new Date()),
  endDate: "",
  accountId: "",
});

const draftFromSeries = (s: RecurringSeries): SeriesDraft => ({
  id: s.id,
  type: s.type,
  description: s.description,
  amount: String(s.amount),
  category: s.category,
  frequency: s.frequency,
  startDate: s.startDate,
  endDate: s.endDate ?? "",
  accountId: s.accountId ?? "",
});

/** The first problem a draft has, or null when it is submittable. */
function validateDraft(draft: SeriesDraft): string | null {
  if (!draft.description.trim()) return "Give the series a name.";
  const amount = Number(draft.amount);
  if (!Number.isFinite(amount) || amount <= 0) return "Enter an amount greater than zero.";
  if (!draft.category) return "Choose a category.";
  if (!draft.startDate) return "Choose a start date.";
  if (draft.endDate && draft.endDate < draft.startDate) {
    return "The end date cannot be before the start date.";
  }
  return null;
}

export default function RecurringSeriesList() {
  const [series, setSeries] = useState<RecurringSeries[]>([]);
  const { confirm, dialogProps } = useConfirm();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Create / edit state. One dialog serves both; `draft.id` tells them apart.
  const [draft, setDraft] = useState<SeriesDraft | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete state
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Untyped, so both directions come back in one request rather than two hooks
  // evicting each other from the shared category cache.
  const { categories } = useCategories();
  const [accounts, setAccounts] = useState<Account[]>([]);

  const fetchSeries = useCallback(async () => {
    try {
      // One list for both types; each template carries its own `type`.
      setSeries(await api.get<RecurringSeries[]>("/api/recurring"));
      setError(null);
    } catch (err) {
      setError(errorMessage(err, "Failed to fetch recurring series"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSeries();
  }, [fetchSeries]);

  useEffect(() => {
    api
      .get<Account[]>("/api/accounts")
      .then(setAccounts)
      .catch(() => setAccounts([]));
  }, []);

  const fetchSeriesDetails = async (id: string) => {
    try {
      const { occurrences } = await api.get<{
        series: RecurringSeries;
        occurrences: Transaction[];
      }>(`/api/recurring/${id}`);

      setSeries((prev) => prev.map((s) => (s.id === id ? { ...s, transactions: occurrences } : s)));
    } catch (err) {
      setError(errorMessage(err, "Failed to fetch series details"));
    }
  };

  const handleToggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      // Fetch details if not already loaded
      const s = series.find((item) => item.id === id);
      if (s && !s.transactions) {
        fetchSeriesDetails(id);
      }
    }
  };

  const openDialog = (next: SeriesDraft) => {
    setDraft(next);
    setEditError(null);
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    if (!draft) return;

    // A Radix `Select` is a button, so `required` on it does nothing and an
    // empty category used to reach the server and come back as a raw zod path.
    const problem = validateDraft(draft);
    if (problem) {
      setEditError(problem);
      return;
    }

    setIsSaving(true);
    setEditError(null);

    const payload = {
      description: draft.description.trim(),
      amount: Number(draft.amount),
      category: draft.category,
      frequency: draft.frequency,
      startDate: draft.startDate,
      endDate: draft.endDate || null,
      accountId: draft.accountId || null,
    };

    try {
      if (draft.id) {
        await api.put(`/api/recurring/${draft.id}`, payload);
      } else {
        await api.post("/api/recurring", { type: draft.type, ...payload });
      }
      // The server also rewrites the occurrences the series produced, so the
      // list is refetched rather than patched from the response.
      await fetchSeries();
      setExpandedId(null);
      emit("recurring-changed");
      emit("transactions-changed");
      setIsDialogOpen(false);
      setDraft(null);
    } catch (err) {
      setEditError(errorMessage(err, "Failed to save the series"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (s: RecurringSeries) => {
    // Say how many rows are affected before asking, rather than promising
    // something the endpoint may not do.
    let linked = s.transactions?.length;
    if (linked === undefined) {
      try {
        const detail = await api.get<{ occurrences: Transaction[] }>(`/api/recurring/${s.id}`);
        linked = detail.occurrences.length;
      } catch {
        linked = undefined;
      }
    }

    const kept =
      linked === undefined
        ? "The transactions it already created are kept."
        : linked === 1
          ? "The 1 transaction it already created is kept and becomes a standalone entry."
          : `The ${linked} transactions it already created are kept and become standalone entries.`;

    if (
      !(await confirm({
        title: "Delete this recurring series?",
        description: `${kept} No new ones will be generated.`,
        confirmLabel: "Delete series",
        destructive: true,
      }))
    ) {
      return;
    }

    setDeletingId(s.id);
    try {
      await api.delete(`/api/recurring/${s.id}`);
      setSeries((prev) => prev.filter((item) => item.id !== s.id));
      if (expandedId === s.id) setExpandedId(null);
      emit("recurring-changed");
      emit("transactions-changed");
    } catch (err) {
      setError(errorMessage(err, "Failed to delete series"));
    } finally {
      setDeletingId(null);
    }
  };

  const getCategoryLabel = (category: string, type: TransactionType) => {
    const known = categories.find((c) => c.type === type && c.name === category);
    if (known) return `${known.emoji} ${known.name}`;
    return type === "expense"
      ? (expenseCategoryLabels[category] ?? category)
      : (incomeCategoryLabels[category] ?? category);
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

  const draftCategories = draft ? categories.filter((c) => c.type === draft.type) : [];

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Recurring Series</CardTitle>
            <CardDescription>Manage your recurring expenses and income</CardDescription>
          </div>
          <div className="flex items-center gap-2">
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
            <Button
              size="sm"
              className="h-8"
              onClick={() => openDialog(emptyDraft(filter === "incomes" ? "income" : "expense"))}
            >
              <Plus className="mr-1 h-4 w-4" />
              Add series
            </Button>
          </div>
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
                  : "Add one here, or convert an existing transaction from the transactions page."}
              </p>
              {!searchQuery && (
                <Button className="mt-4" onClick={() => openDialog(emptyDraft())}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add recurring series
                </Button>
              )}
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
                  {/* Main row. Clicking anywhere is a mouse shortcut; the chevron
                      button is the keyboard and screen-reader control. */}
                  <div
                    role="presentation"
                    className="hover:bg-muted/50 flex cursor-pointer items-center gap-4 p-4"
                    onClick={() => handleToggleExpand(s.id)}
                  >
                    <button
                      type="button"
                      aria-expanded={expandedId === s.id}
                      aria-label={`Details for ${s.description}`}
                      className="text-muted-foreground hover:text-foreground shrink-0 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleExpand(s.id);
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
                          {s.endDate
                            ? `${formatDate(s.startDate)} - ${formatDate(s.endDate)}`
                            : `From ${formatDate(s.startDate)}`}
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
                        {formatCurrency(s.amount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-primary h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDialog(draftFromSeries(s));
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
                          handleDelete(s);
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
                                  {formatDate(t.date)}
                                </p>
                              </div>
                              {/* Direction is carried by `type`, not by the sign
                                  of `amount`, so it has to be rendered. */}
                              <span
                                className={cn(
                                  "font-medium",
                                  t.type === "expense"
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-green-600 dark:text-green-400",
                                )}
                              >
                                {t.type === "expense" ? "-" : "+"}
                                {formatCurrency(t.amount)}
                              </span>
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

      {/* Create / edit dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {draft?.id ? "Edit Recurring Series" : "New Recurring Series"}
            </DialogTitle>
            <DialogDescription>
              {draft?.id
                ? "Changes apply to the series and to the transactions it has already created."
                : "Transactions are generated from this series automatically."}
            </DialogDescription>
          </DialogHeader>

          {editError && (
            <div className="bg-destructive/10 border-destructive/20 text-destructive rounded-md border px-4 py-3 text-sm">
              {editError}
            </div>
          )}

          {draft && (
            <div className="space-y-4 py-2">
              {!draft.id && (
                <div className="space-y-2">
                  <Label htmlFor="series-type">Type</Label>
                  <Select
                    value={draft.type}
                    onValueChange={(value) =>
                      // The categories differ per direction, so a change clears
                      // any category already picked for the other one.
                      setDraft({ ...draft, type: value as TransactionType, category: "" })
                    }
                  >
                    <SelectTrigger id="series-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense">Expense</SelectItem>
                      <SelectItem value="income">Income</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="series-name">Name</Label>
                <Input
                  id="series-name"
                  placeholder="e.g., Netflix Subscription, Rent, etc."
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="series-amount">Amount</Label>
                  <Input
                    id="series-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={draft.amount}
                    onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="series-category">Category</Label>
                  <Select
                    value={draft.category}
                    onValueChange={(value) => setDraft({ ...draft, category: value })}
                  >
                    <SelectTrigger id="series-category">
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {draftCategories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.name}>
                          {cat.emoji} {cat.name.charAt(0).toUpperCase() + cat.name.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="series-frequency">Frequency</Label>
                  <Select
                    value={draft.frequency}
                    onValueChange={(value) => setDraft({ ...draft, frequency: value as Frequency })}
                  >
                    <SelectTrigger id="series-frequency">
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
                <div className="space-y-2">
                  <Label htmlFor="series-account">Account</Label>
                  <Select
                    value={draft.accountId}
                    onValueChange={(value) => setDraft({ ...draft, accountId: value })}
                  >
                    <SelectTrigger id="series-account">
                      <SelectValue placeholder="Select account" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((account) => (
                        <SelectItem key={account.id} value={account.id}>
                          {account.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="series-start-date">Start Date</Label>
                  <Input
                    id="series-start-date"
                    type="date"
                    value={draft.startDate}
                    onChange={(e) => setDraft({ ...draft, startDate: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="series-end-date">End Date (Optional)</Label>
                  <Input
                    id="series-end-date"
                    type="date"
                    value={draft.endDate}
                    onChange={(e) => setDraft({ ...draft, endDate: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : draft?.id ? (
                "Save Changes"
              ) : (
                "Create Series"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
