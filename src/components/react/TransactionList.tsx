import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
  Repeat,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getCategoryEmoji } from "@/lib/category-types";
import type { Tables } from "@/lib/database.types";
import type { EditMode } from "@/lib/edit-types";

import CategorySwitcher from "./CategorySwitcher";
import DeleteConfirmationDialog from "./DeleteConfirmationDialog";
import DeleteRecurringDialog, { type DeleteMode } from "./DeleteRecurringDialog";
import EditEntryModal from "./EditEntryModal";
import EditRecurringDialog from "./EditRecurringDialog";
import EditTransactionModal from "./EditTransactionModal";
import MerchantIcon from "./MerchantIcon";
import RecurringConversionModal from "./RecurringConversionModal";
import TransactionFilters, { type FilterState } from "./TransactionFilters";
import TransferDetailDialog from "./TransferDetailDialog";

type FilterType = "all" | "expenses" | "incomes";

type Expense = Tables<"expenses">;
type Income = Tables<"incomes">;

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

interface Transaction {
  id: number;
  type: "expense" | "income" | "transfer";
  amount: number;
  description: string;
  category: string;
  category_source?: string;
  transaction_date: string;
  recurring_id: number | null;
  account_id: number | null;
  account_name?: string;
  created_at: string;
  updated_at: string;
  merchant?: {
    id: string;
    name: string;
    domain: string | null;
    logo_url: string | null;
  } | null;
  aiConfidence?: number;
  aiCategory?: string;
  aiReason?: string;
  transferPair?: TransferPair;
}

interface TransactionsResponse {
  data: Transaction[];
  total: number;
  page: number;
  limit: number;
  transferPairs?: TransferPair[];
  transferRemovedIds?: string[];
  aiEnabled: boolean;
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

interface TransactionListProps {
  startDate?: string;
  endDate?: string;
  accountId?: number | null;
  trackerId?: number;
}

export default function TransactionList({
  startDate,
  endDate,
  accountId,
  trackerId,
}: TransactionListProps) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [_deletingType, setDeletingType] = useState<"expense" | "income" | null>(null);
  const [deleteDialogTransaction, setDeleteDialogTransaction] = useState<Transaction | null>(null);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [filter, setFilter] = useState<FilterType>("all");

  // AI settings
  const [aiEnabled, setAiEnabled] = useState(false);
  const [showAiNudge, setShowAiNudge] = useState(false);
  const [isRecategorizing, setIsRecategorizing] = useState(false);
  const [recategorizeMessage, setRecategorizeMessage] = useState<string | null>(null);

  // Fetch AI configuration status
  useEffect(() => {
    let cancelled = false;
    fetch("/api/tracker-settings")
      .then((res) => res.json().catch(() => ({})))
      .then((data) => {
        if (!cancelled) {
          const configured = data.settings?.ai_enabled === true;
          setShowAiNudge(!configured);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trackerId]);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 20;

  // Filters state
  const [filters, setFilters] = useState<FilterState>({
    search: "",
    categories: [],
    sortBy: "transaction_date",
    sortOrder: "desc",
    dateRange:
      startDate && endDate ? { from: new Date(startDate), to: new Date(endDate) } : undefined,
    aiCategorized: false,
  });

  // Sync external date range changes into local filters
  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      dateRange:
        startDate && endDate ? { from: new Date(startDate), to: new Date(endDate) } : undefined,
    }));
  }, [startDate, endDate]);

  // Edit state
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [showEditRecurringDialog, setShowEditRecurringDialog] = useState(false);
  const [selectedEditMode, setSelectedEditMode] = useState<EditMode>("single");
  const [showEditModal, setShowEditModal] = useState(false);

  // New edit/delete modal state (for simple transactions)
  const [showEditTransactionModal, setShowEditTransactionModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null);

  // Convert to recurring state
  const [convertingTransaction, setConvertingTransaction] = useState<Transaction | null>(null);
  const [showConversionModal, setShowConversionModal] = useState(false);

  const [selectedTransferPair, setSelectedTransferPair] = useState<TransferPair | null>(null);
  const [showTransferDialog, setShowTransferDialog] = useState(false);

  const [undoToast, setUndoToast] = useState<{
    transactionId: number;
    previousCategory: string;
    newCategory: string;
    type: "expense" | "income";
  } | null>(null);

  const showAccountColumn = accountId === null || accountId === undefined;

  const handleTransferClick = (transaction: Transaction) => {
    if (transaction.transferPair) {
      setSelectedTransferPair(transaction.transferPair);
      setShowTransferDialog(true);
    }
  };

  const handleTransferUnlink = async () => {
    await fetchTransactions();
    window.dispatchEvent(new CustomEvent("expense-deleted"));
    window.dispatchEvent(new CustomEvent("income-deleted"));
  };

  const handleCategoryChange = async (transaction: Transaction, newCategory: string) => {
    const previous = transaction.category;
    setTransactions((prev) =>
      prev.map((t) =>
        t.id === transaction.id && t.type === transaction.type
          ? { ...t, category: newCategory, category_source: "manual" }
          : t,
      ),
    );

    setUndoToast({
      transactionId: transaction.id,
      previousCategory: previous,
      newCategory,
      type: transaction.type as "expense" | "income",
    });

    setTimeout(
      () =>
        setUndoToast((prev) => {
          if (prev && prev.transactionId === transaction.id && prev.newCategory === newCategory) {
            return null;
          }
          return prev;
        }),
      5000,
    );
  };

  const handleUndoCategoryChange = async () => {
    if (!undoToast) return;
    const { transactionId, previousCategory, type } = undoToast;

    try {
      await fetch(`/api/transactions/${transactionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category: previousCategory }),
      });

      setTransactions((prev) =>
        prev.map((t) =>
          t.id === transactionId && t.type === type ? { ...t, category: previousCategory } : t,
        ),
      );
    } catch {
      // Undo is best-effort: the list refreshes from the server anyway.
    }

    setUndoToast(null);
  };

  const fetchTransactions = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(currentPage));
      params.set("limit", String(pageSize));

      // Date range from filters
      if (filters.dateRange?.from) {
        params.set("startDate", format(filters.dateRange.from, "yyyy-MM-dd"));
      }
      if (filters.dateRange?.to) {
        params.set("endDate", format(filters.dateRange.to, "yyyy-MM-dd"));
      }

      // Search
      if (filters.search) {
        params.set("search", filters.search);
      }

      // Categories (only if not showing all)
      if (filters.categories.length > 0) {
        params.set("category", filters.categories[0]); // API supports single category
      }

      // Sorting
      params.set("sortBy", filters.sortBy);
      params.set("sortOrder", filters.sortOrder);

      // Account filter
      if (accountId) {
        params.set("accountId", String(accountId));
      }

      // AI filter
      if (filters.aiCategorized) {
        params.set("aiCategorized", "true");
      }

      const response = await fetch(`/api/transactions?${params.toString()}`);
      const result: TransactionsResponse = await response.json();

      if (!response.ok) {
        setError(
          "error" in result ? (result as { error: string }).error : "Failed to fetch transactions",
        );
        return;
      }

      setTransactions(result.data ?? []);
      setTotalCount(result.total);
      setAiEnabled(result.aiEnabled);
      setError(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [currentPage, filters, accountId]);

  useEffect(() => {
    fetchTransactions();

    const handleExpenseCreated = () => fetchTransactions();
    const handleExpenseUpdated = () => fetchTransactions();
    const handleExpenseDeleted = () => fetchTransactions();
    const handleIncomeCreated = () => fetchTransactions();
    const handleIncomeUpdated = () => fetchTransactions();
    const handleIncomeDeleted = () => fetchTransactions();

    window.addEventListener("expense-created", handleExpenseCreated);
    window.addEventListener("expense-updated", handleExpenseUpdated);
    window.addEventListener("expense-deleted", handleExpenseDeleted);
    window.addEventListener("income-created", handleIncomeCreated);
    window.addEventListener("income-updated", handleIncomeUpdated);
    window.addEventListener("income-deleted", handleIncomeDeleted);

    return () => {
      window.removeEventListener("expense-created", handleExpenseCreated);
      window.removeEventListener("expense-updated", handleExpenseUpdated);
      window.removeEventListener("expense-deleted", handleExpenseDeleted);
      window.removeEventListener("income-created", handleIncomeCreated);
      window.removeEventListener("income-updated", handleIncomeUpdated);
      window.removeEventListener("income-deleted", handleIncomeDeleted);
    };
  }, [fetchTransactions]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  const executeDelete = async (
    id: number,
    type: "expense" | "income",
    mode: DeleteMode = "single",
  ) => {
    setDeletingId(id);
    setDeletingType(type);

    try {
      const endpoint = type === "expense" ? `/api/expenses/${id}` : `/api/incomes/${id}`;
      const response = await fetch(`${endpoint}?mode=${mode}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const result = await response.json();
        setError(result.error || `Failed to delete ${type}`);
        return;
      }

      await fetchTransactions();
      window.dispatchEvent(new CustomEvent(`${type}-deleted`));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setDeletingId(null);
      setDeletingType(null);
    }
  };

  const handleDeleteClick = (transaction: Transaction) => {
    if (transaction.recurring_id) {
      setDeleteDialogTransaction(transaction);
    } else {
      // Use new delete confirmation dialog for non-recurring transactions
      setTransactionToDelete(transaction);
      setShowDeleteDialog(true);
    }
  };

  const handleRecurringDeleteConfirm = async (mode: DeleteMode) => {
    if (!deleteDialogTransaction) return;
    await executeDelete(deleteDialogTransaction.id, deleteDialogTransaction.type, mode);
    setDeleteDialogTransaction(null);
  };

  // Edit handlers
  const handleEditClick = (transaction: Transaction) => {
    setEditingTransaction(transaction);

    if (transaction.recurring_id) {
      setShowEditRecurringDialog(true);
    } else {
      // Use new simplified edit modal for non-recurring transactions
      setShowEditTransactionModal(true);
    }
  };

  const handleEditRecurringSelect = (mode: "single" | "series") => {
    setShowEditRecurringDialog(false);

    if (mode === "series") {
      setSelectedEditMode("future");
    } else {
      setSelectedEditMode("single");
    }

    setShowEditModal(true);
  };

  const handleEditSuccess = () => {
    fetchTransactions();
    setShowEditModal(false);
    setEditingTransaction(null);
  };

  const handleEditTransactionSuccess = () => {
    fetchTransactions();
    setShowEditTransactionModal(false);
    setEditingTransaction(null);
  };

  const handleDeleteSuccess = () => {
    fetchTransactions();
    setShowDeleteDialog(false);
    setTransactionToDelete(null);
  };

  // Convert to recurring handlers
  const handleConvertClick = (transaction: Transaction) => {
    setConvertingTransaction(transaction);
    setShowConversionModal(true);
  };

  const handleConversionSuccess = () => {
    fetchTransactions();
    window.dispatchEvent(new CustomEvent("recurring-series-created"));
  };

  const handleClearAllData = async () => {
    if (
      !confirm(
        "WARNING: This will delete ALL your expenses and incomes. This action cannot be undone. Are you sure?",
      )
    ) {
      return;
    }

    setIsClearingAll(true);
    try {
      const response = await fetch("/api/admin/clear-data", {
        method: "POST",
      });

      if (!response.ok) {
        const result = await response.json();
        setError(result.error || "Failed to clear data");
        return;
      }

      await fetchTransactions();
      window.dispatchEvent(new CustomEvent("expense-deleted"));
      window.dispatchEvent(new CustomEvent("income-deleted"));
      alert("All expenses and incomes have been deleted!");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsClearingAll(false);
    }
  };

  const handleRecategorize = async () => {
    setIsRecategorizing(true);
    setRecategorizeMessage(null);
    const transactionIds = categoryFilteredTransactions
      .filter((t) => t.type !== "transfer")
      .map((t) => t.id);
    try {
      const response = await fetch("/api/ai/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction_ids: transactionIds }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Re-categorization failed");
      }
      setRecategorizeMessage(
        `Categorized ${result.meta?.ai_categorized ?? 0} with AI, ${result.meta?.fallback ?? 0} by keyword`,
      );
      await fetchTransactions();
    } catch (err) {
      setRecategorizeMessage(err instanceof Error ? err.message : "Re-categorization failed");
    } finally {
      setIsRecategorizing(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr + "T00:00:00").toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const formatAmount = (amount: number, type: string = "expense") => {
    if (type === "transfer") {
      return new Intl.NumberFormat("de-DE", {
        style: "currency",
        currency: "EUR",
      }).format(Math.abs(amount));
    }
    return new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR",
    }).format(Math.abs(amount));
  };

  const getCategoryLabel = (transaction: Transaction) => {
    if (transaction.type === "transfer") return "Transfer";
    if (transaction.type === "expense") {
      return expenseCategoryLabels[transaction.category] || transaction.category;
    }
    return incomeCategoryLabels[transaction.category] || transaction.category;
  };

  // Transform Transaction back to database format for editing
  const transformToDbEntry = (transaction: Transaction | null): Expense | Income | null => {
    if (!transaction) return null;

    if (transaction.type === "expense") {
      return {
        id: transaction.id,
        amount: Math.abs(transaction.amount),
        category: transaction.category,
        category_source: transaction.category_source || "keyword",
        description: transaction.description,
        expense_date: transaction.transaction_date,
        recurring_expense_id: transaction.recurring_id,
        created_at: transaction.created_at,
        updated_at: transaction.updated_at,
        user_id: "", // Will be set by the API
        reconciled: false,
        tracker_id: trackerId || 0,
        account_id: transaction.account_id,
      } as Expense;
    } else {
      return {
        id: transaction.id,
        amount: transaction.amount,
        category: transaction.category,
        category_source: transaction.category_source || "keyword",
        description: transaction.description,
        income_date: transaction.transaction_date,
        recurring_income_id: transaction.recurring_id,
        created_at: transaction.created_at,
        updated_at: transaction.updated_at,
        user_id: "", // Will be set by the API
        reconciled: false,
        tracker_id: trackerId || 0,
        account_id: transaction.account_id,
      } as Income;
    }
  };

  // Group transactions by month/year for section headers
  const groupTransactionsByMonth = (transactions: Transaction[]) => {
    const groups: { [key: string]: Transaction[] } = {};

    transactions.forEach((transaction) => {
      const date = new Date(transaction.transaction_date);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(transaction);
    });

    return groups;
  };

  const formatMonthHeader = (key: string) => {
    const [year, month] = key.split("-");
    const date = new Date(parseInt(year), parseInt(month) - 1);
    return date.toLocaleDateString("en-US", { year: "numeric", month: "long" });
  };

  // Filter transactions based on selected filter (type filter)
  const filteredTransactions = transactions.filter((transaction) => {
    if (filter === "all") return true;
    if (filter === "expenses") return transaction.type === "expense";
    if (filter === "incomes") return transaction.type === "income";
    return true;
  });

  // Additional client-side filtering for categories (since API only supports single category)
  const categoryFilteredTransactions = filteredTransactions.filter((transaction) => {
    if (filters.categories.length === 0) return true;
    return filters.categories.includes(transaction.category);
  });

  const groupedTransactions = groupTransactionsByMonth(categoryFilteredTransactions);
  const sortedKeys = Object.keys(groupedTransactions).sort((a, b) => b.localeCompare(a));

  const totalPages = Math.ceil(totalCount / pageSize);

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Transaction History</CardTitle>
              <CardDescription>
                {totalCount > 0 ? (
                  <>
                    Showing {categoryFilteredTransactions.length} of {totalCount} transactions
                  </>
                ) : (
                  "All your expenses and income in one place"
                )}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
              {aiEnabled && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRecategorize}
                  disabled={isRecategorizing || categoryFilteredTransactions.length === 0}
                  className="shrink-0 gap-2"
                >
                  {isRecategorizing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">Re-categorize</span>
                </Button>
              )}
              <Button
                variant="destructive"
                size="sm"
                onClick={handleClearAllData}
                disabled={isClearingAll || transactions.length === 0}
                className="shrink-0 gap-2"
              >
                {isClearingAll ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <AlertTriangle className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Clear All Data</span>
              </Button>
            </div>
          </div>

          {/* Filters */}
          <TransactionFilters
            onFiltersChange={setFilters}
            dateRange={filters.dateRange}
            aiEnabled={aiEnabled}
          />
        </CardHeader>
        <CardContent>
          {recategorizeMessage && (
            <div
              className={`mb-4 flex items-center gap-2 rounded-md px-4 py-3 text-sm ${
                recategorizeMessage.includes("failed")
                  ? "bg-destructive/10 border-destructive/20 text-destructive border"
                  : "border border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300"
              }`}
            >
              {recategorizeMessage.includes("failed") ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              {recategorizeMessage}
              <button
                type="button"
                onClick={() => setRecategorizeMessage(null)}
                className="ml-auto text-current opacity-70 hover:opacity-100"
                aria-label="Dismiss"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {undoToast && (
            <div className="bg-primary/10 border-primary/20 mb-4 flex items-center gap-2 rounded-md border px-4 py-2 text-sm">
              <span>
                Category changed to{" "}
                <span className="font-medium">
                  {getCategoryEmoji(undoToast.newCategory)}{" "}
                  {getCategoryLabel({ category: undoToast.newCategory } as Transaction)}
                </span>
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-7 gap-1 text-xs"
                onClick={handleUndoCategoryChange}
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </Button>
              <button
                type="button"
                onClick={() => setUndoToast(null)}
                className="text-current opacity-70 hover:opacity-100"
                aria-label="Dismiss"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          {showAiNudge && !isLoading && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800 dark:bg-amber-950">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="flex-1 text-sm">
                <p className="font-medium text-amber-800 dark:text-amber-200">
                  Enable AI Categorization
                </p>
                <p className="mt-0.5 text-amber-700 dark:text-amber-300">
                  Automatically categorize your transactions using AI. Configure your LiteLLM
                  connection in settings to get started.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={`/dashboard/settings`}
                  className="inline-flex items-center rounded-md bg-amber-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600"
                >
                  Open Settings
                </a>
                <button
                  type="button"
                  onClick={() => setShowAiNudge(false)}
                  className="text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
              <span className="text-muted-foreground ml-2">Loading transactions...</span>
            </div>
          ) : error ? (
            <div className="bg-destructive/10 border-destructive/20 text-destructive rounded-md border px-4 py-3 text-sm">
              {error}
            </div>
          ) : categoryFilteredTransactions.length === 0 ? (
            <div className="text-muted-foreground py-12 text-center">
              <p className="text-lg font-medium">
                {filter === "all" ? "No transactions found" : `No ${filter} found`}
              </p>
              <p className="mt-1 text-sm">
                {filter === "all"
                  ? "Try adjusting your filters or add a new transaction."
                  : `Try changing the filter to see all transactions.`}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {sortedKeys.map((monthKey) => (
                <div key={monthKey}>
                  {/* Month header */}
                  <h3 className="text-muted-foreground mb-3 px-1 text-sm font-semibold">
                    {formatMonthHeader(monthKey)}
                  </h3>

                  {/* Desktop table view */}
                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                            Date
                          </th>
                          {showAccountColumn && (
                            <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                              Account
                            </th>
                          )}
                          <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                            Description
                          </th>
                          <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                            Merchant
                          </th>
                          <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                            Category
                          </th>
                          <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                            Confidence
                          </th>
                          <th className="text-muted-foreground px-2 py-2 text-left text-sm font-medium">
                            Type
                          </th>
                          <th className="text-muted-foreground px-2 py-2 text-right text-sm font-medium">
                            Amount
                          </th>
                          <th className="w-[100px]"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupedTransactions[monthKey].map((transaction) => (
                          <tr
                            key={`${transaction.type}-${transaction.recurring_id || "0"}-${transaction.id}`}
                            className={`border-b last:border-0 ${transaction.type === "transfer" ? "hover:bg-accent/50 cursor-pointer" : ""}`}
                            onClick={
                              transaction.type === "transfer"
                                ? () => handleTransferClick(transaction)
                                : undefined
                            }
                          >
                            <td className="px-2 py-3">
                              <span className="font-medium">
                                {formatDate(transaction.transaction_date)}
                              </span>
                            </td>
                            {showAccountColumn && (
                              <td className="px-2 py-3">
                                {transaction.type === "transfer" ? (
                                  <div className="flex items-center gap-1">
                                    <Badge variant="outline" className="text-xs">
                                      {transaction.transferPair?.fromAccountName ||
                                        transaction.account_name ||
                                        "-"}
                                    </Badge>
                                    <ArrowLeftRight className="text-muted-foreground h-3 w-3" />
                                    <Badge variant="outline" className="text-xs">
                                      {transaction.transferPair?.toAccountName || "-"}
                                    </Badge>
                                  </div>
                                ) : (
                                  <Badge variant="outline" className="text-xs">
                                    {transaction.account_name || (
                                      <span className="text-muted-foreground">-</span>
                                    )}
                                  </Badge>
                                )}
                              </td>
                            )}
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <div className="flex items-center gap-1.5">
                                  <ArrowLeftRight className="text-muted-foreground h-4 w-4 shrink-0" />
                                  <span className="font-medium">{transaction.description}</span>
                                  <ExternalLink className="text-muted-foreground h-3 w-3 shrink-0" />
                                </div>
                              ) : (
                                transaction.description
                              )}
                            </td>
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <span className="text-muted-foreground text-sm">-</span>
                              ) : transaction.merchant ? (
                                <div className="flex items-center gap-2">
                                  <MerchantIcon
                                    name={transaction.merchant.name}
                                    logoUrl={transaction.merchant.logo_url}
                                    size="sm"
                                  />
                                  <span className="text-sm">{transaction.merchant.name}</span>
                                </div>
                              ) : (
                                <span className="text-muted-foreground text-sm">-</span>
                              )}
                            </td>
                            <td className="px-2 py-3">
                              <div className="flex items-center gap-1.5">
                                {transaction.type !== "transfer" ? (
                                  <CategorySwitcher
                                    currentCategory={transaction.category}
                                    transactionType={transaction.type as "expense" | "income"}
                                    transactionId={transaction.id}
                                    onCategoryChanged={(newCat) =>
                                      handleCategoryChange(transaction, newCat)
                                    }
                                  >
                                    <Badge
                                      variant="secondary"
                                      className="hover:bg-secondary/80 cursor-pointer transition-colors"
                                    >
                                      {getCategoryEmoji(transaction.category)}{" "}
                                      {getCategoryLabel(transaction)}
                                    </Badge>
                                  </CategorySwitcher>
                                ) : (
                                  <Badge variant="outline">{getCategoryLabel(transaction)}</Badge>
                                )}
                                {transaction.category_source &&
                                  transaction.category_source !== "keyword" && (
                                    <span
                                      className={`text-[10px] font-medium tracking-wider uppercase ${
                                        transaction.category_source === "manual"
                                          ? "text-blue-500 dark:text-blue-400"
                                          : transaction.category_source === "ai"
                                            ? "text-purple-500 dark:text-purple-400"
                                            : "text-orange-500 dark:text-orange-400"
                                      }`}
                                      title={
                                        transaction.category_source === "manual"
                                          ? "Manually set — will never be overridden"
                                          : transaction.category_source === "ai"
                                            ? "Set by AI categorization"
                                            : "Inherited from merchant category"
                                      }
                                    >
                                      {transaction.category_source === "manual"
                                        ? "M"
                                        : transaction.category_source === "ai"
                                          ? "AI"
                                          : "MCH"}
                                    </span>
                                  )}
                              </div>
                            </td>
                            <td className="px-2 py-3">
                              {transaction.aiConfidence != null ? (
                                <span
                                  className={`inline-flex cursor-help items-center gap-0.5 text-[11px] font-medium ${
                                    transaction.aiConfidence >= 0.8
                                      ? "text-green-600 dark:text-green-400"
                                      : transaction.aiConfidence >= 0.5
                                        ? "text-yellow-600 dark:text-yellow-400"
                                        : "text-red-500 dark:text-red-400"
                                  }`}
                                  title={transaction.aiReason || undefined}
                                >
                                  <Sparkles className="h-3 w-3" />
                                  {Math.round(transaction.aiConfidence * 100)}%
                                </span>
                              ) : (
                                <span className="text-muted-foreground text-sm">-</span>
                              )}
                            </td>
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <Badge variant="outline" className="gap-1">
                                  <ArrowLeftRight className="h-3 w-3" />
                                  Transfer
                                </Badge>
                              ) : transaction.recurring_id ? (
                                <Badge variant="outline" className="gap-1">
                                  <Repeat className="h-3 w-3" />
                                  Recurring
                                </Badge>
                              ) : (
                                <Badge variant="outline">One-time</Badge>
                              )}
                            </td>
                            <td className="px-2 py-3 text-right">
                              <span
                                className={`font-semibold ${
                                  transaction.type === "transfer"
                                    ? "text-blue-600 dark:text-blue-400"
                                    : transaction.type === "expense"
                                      ? "text-red-600 dark:text-red-400"
                                      : "text-green-600 dark:text-green-400"
                                }`}
                              >
                                {transaction.type === "transfer"
                                  ? ""
                                  : transaction.type === "expense"
                                    ? "-"
                                    : "+"}
                                {formatAmount(transaction.amount, transaction.type)}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <div className="flex items-center justify-end">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-muted-foreground hover:text-primary h-8 w-8"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTransferClick(transaction);
                                    }}
                                    aria-label="View transfer details"
                                    title="View details"
                                  >
                                    <ExternalLink className="h-4 w-4" />
                                  </Button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1">
                                  {!transaction.recurring_id && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="text-muted-foreground hover:text-primary h-8 w-8"
                                      onClick={() => handleConvertClick(transaction)}
                                      aria-label={`Convert ${transaction.description} to recurring`}
                                      title="Convert to recurring"
                                    >
                                      <RefreshCw className="h-4 w-4" />
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-muted-foreground hover:text-primary h-8 w-8"
                                    onClick={() => handleEditClick(transaction)}
                                    aria-label={`Edit ${transaction.description}`}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-muted-foreground hover:text-destructive h-8 w-8"
                                    onClick={() => handleDeleteClick(transaction)}
                                    disabled={deletingId === transaction.id}
                                    aria-label={`Delete ${transaction.description}`}
                                  >
                                    {deletingId === transaction.id ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-4 w-4" />
                                    )}
                                  </Button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile card view */}
                  <div className="space-y-3 sm:hidden">
                    {groupedTransactions[monthKey].map((transaction) => (
                      <div
                        key={`${transaction.type}-${transaction.recurring_id || "0"}-${transaction.id}`}
                        className={`flex flex-col gap-2 rounded-lg border p-3 ${transaction.type === "transfer" ? "hover:bg-accent/50 cursor-pointer border-blue-300 dark:border-blue-700" : ""}`}
                        onClick={
                          transaction.type === "transfer"
                            ? () => handleTransferClick(transaction)
                            : undefined
                        }
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {transaction.type === "transfer" && (
                                <ArrowLeftRight className="text-muted-foreground mr-1 inline-block h-3.5 w-3.5" />
                              )}
                              {transaction.description}
                            </p>
                            {transaction.type === "transfer" ? (
                              <p className="text-muted-foreground mt-0.5 text-xs">
                                {transaction.transferPair?.fromAccountName} →{" "}
                                {transaction.transferPair?.toAccountName}
                              </p>
                            ) : transaction.merchant ? (
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <MerchantIcon
                                  name={transaction.merchant.name}
                                  logoUrl={transaction.merchant.logo_url}
                                  size="sm"
                                />
                                <span className="text-muted-foreground text-xs">
                                  {transaction.merchant.name}
                                </span>
                              </div>
                            ) : null}
                            <p className="text-muted-foreground mt-0.5 text-xs">
                              {formatDate(transaction.transaction_date)}
                            </p>
                            {showAccountColumn &&
                              transaction.type !== "transfer" &&
                              transaction.account_name && (
                                <Badge variant="outline" className="mt-1 text-xs">
                                  {transaction.account_name}
                                </Badge>
                              )}
                          </div>
                          <div className="shrink-0 text-right">
                            <p
                              className={`text-sm font-semibold ${
                                transaction.type === "transfer"
                                  ? "text-blue-600 dark:text-blue-400"
                                  : transaction.type === "expense"
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-green-600 dark:text-green-400"
                              }`}
                            >
                              {transaction.type === "transfer"
                                ? ""
                                : transaction.type === "expense"
                                  ? "-"
                                  : "+"}
                              {formatAmount(transaction.amount, transaction.type)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {transaction.type !== "transfer" ? (
                              <CategorySwitcher
                                currentCategory={transaction.category}
                                transactionType={transaction.type as "expense" | "income"}
                                transactionId={transaction.id}
                                onCategoryChanged={(newCat) =>
                                  handleCategoryChange(transaction, newCat)
                                }
                              >
                                <Badge
                                  variant="secondary"
                                  className="hover:bg-secondary/80 cursor-pointer text-xs transition-colors"
                                >
                                  {getCategoryEmoji(transaction.category)}{" "}
                                  {getCategoryLabel(transaction)}
                                </Badge>
                              </CategorySwitcher>
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                {getCategoryLabel(transaction)}
                              </Badge>
                            )}
                            {transaction.category_source &&
                              transaction.category_source !== "keyword" && (
                                <span
                                  className={`text-[10px] font-medium tracking-wider uppercase ${
                                    transaction.category_source === "manual"
                                      ? "text-blue-500 dark:text-blue-400"
                                      : transaction.category_source === "ai"
                                        ? "text-purple-500 dark:text-purple-400"
                                        : "text-orange-500 dark:text-orange-400"
                                  }`}
                                  title={
                                    transaction.category_source === "manual"
                                      ? "Manually set — will never be overridden"
                                      : transaction.category_source === "ai"
                                        ? "Set by AI categorization"
                                        : "Inherited from merchant category"
                                  }
                                >
                                  {transaction.category_source === "manual"
                                    ? "M"
                                    : transaction.category_source === "ai"
                                      ? "AI"
                                      : "MCH"}
                                </span>
                              )}
                            {transaction.aiConfidence != null && (
                              <span
                                className={`inline-flex cursor-help items-center gap-0.5 text-[11px] font-medium ${
                                  transaction.aiConfidence >= 0.8
                                    ? "text-green-600 dark:text-green-400"
                                    : transaction.aiConfidence >= 0.5
                                      ? "text-yellow-600 dark:text-yellow-400"
                                      : "text-red-500 dark:text-red-400"
                                }`}
                                title={transaction.aiReason || undefined}
                              >
                                <Sparkles className="h-3 w-3" />
                                {Math.round(transaction.aiConfidence * 100)}%
                              </span>
                            )}
                            {transaction.type === "transfer" ? (
                              <Badge variant="outline" className="gap-1 text-xs">
                                <ArrowLeftRight className="h-3 w-3" />
                                Transfer
                              </Badge>
                            ) : transaction.recurring_id ? (
                              <Badge variant="outline" className="gap-1 text-xs">
                                <Repeat className="h-3 w-3" />
                                Recurring
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs">
                                One-time
                              </Badge>
                            )}
                          </div>
                          {transaction.type !== "transfer" && (
                            <div className="flex shrink-0 items-center gap-1">
                              {!transaction.recurring_id && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-muted-foreground hover:text-primary h-8 w-8"
                                  onClick={() => handleConvertClick(transaction)}
                                  aria-label={`Convert ${transaction.description} to recurring`}
                                  title="Convert to recurring"
                                >
                                  <RefreshCw className="h-4 w-4" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-primary h-8 w-8"
                                onClick={() => handleEditClick(transaction)}
                                aria-label={`Edit ${transaction.description}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground hover:text-destructive h-8 w-8"
                                onClick={() => handleDeleteClick(transaction)}
                                disabled={deletingId === transaction.id}
                                aria-label={`Delete ${transaction.description}`}
                              >
                                {deletingId === transaction.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1 || isLoading}
                    className="gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <span className="text-muted-foreground text-sm">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages || isLoading}
                    className="gap-1"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <DeleteRecurringDialog
        open={deleteDialogTransaction !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteDialogTransaction(null);
        }}
        onConfirm={handleRecurringDeleteConfirm}
        itemType={deleteDialogTransaction?.type || "expense"}
      />

      <EditRecurringDialog
        open={showEditRecurringDialog}
        onOpenChange={(open) => {
          if (!open) {
            setShowEditRecurringDialog(false);
            setEditingTransaction(null);
          }
        }}
        onSelectMode={handleEditRecurringSelect}
        itemType={editingTransaction?.type || "expense"}
      />

      <EditEntryModal
        open={showEditModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowEditModal(false);
            setEditingTransaction(null);
          }
        }}
        entry={transformToDbEntry(editingTransaction)}
        type={editingTransaction?.type || "expense"}
        editMode={selectedEditMode}
        onSuccess={handleEditSuccess}
      />

      <RecurringConversionModal
        open={showConversionModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowConversionModal(false);
            setConvertingTransaction(null);
          }
        }}
        onSuccess={handleConversionSuccess}
        sourceTransaction={convertingTransaction}
        trackerId={trackerId}
      />

      {/* New simplified edit/delete modals for non-recurring transactions */}
      <EditTransactionModal
        open={showEditTransactionModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowEditTransactionModal(false);
            setEditingTransaction(null);
          }
        }}
        transaction={editingTransaction}
        onSuccess={handleEditTransactionSuccess}
      />

      <DeleteConfirmationDialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          if (!open) {
            setShowDeleteDialog(false);
            setTransactionToDelete(null);
          }
        }}
        transaction={transactionToDelete}
        onSuccess={handleDeleteSuccess}
      />

      <TransferDetailDialog
        open={showTransferDialog}
        onOpenChange={setShowTransferDialog}
        pair={selectedTransferPair}
        onUnlink={handleTransferUnlink}
      />
    </>
  );
}
