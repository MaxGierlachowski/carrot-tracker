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
import { type KeyboardEvent, useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConfirm } from "@/hooks/useConfirm";
import { useTransactions } from "@/hooks/useTransactions";
import { api, errorMessage } from "@/lib/api-client";
import { getCategoryEmoji } from "@/lib/category-types";
import type { EditMode } from "@/lib/edit-types";
import { emit } from "@/lib/events";
import { formatCurrency, formatDate } from "@/lib/format";
import type {
  CategorizeResponse,
  TrackerSettings,
  Transaction as WireTransaction,
  TransactionType,
  TransferPair,
} from "@/shared/types";

import CategorySwitcher from "./CategorySwitcher";
import DeleteConfirmationDialog from "./DeleteConfirmationDialog";
import DeleteRecurringDialog, { type DeleteMode } from "./DeleteRecurringDialog";
import EditEntryModal from "./EditEntryModal";
import EditRecurringDialog from "./EditRecurringDialog";
import EditTransactionModal from "./EditTransactionModal";
import MerchantIcon from "./MerchantIcon";
import RecurringConversionModal from "./RecurringConversionModal";
import TransactionFilters from "./TransactionFilters";
import TransferDetailDialog from "./TransferDetailDialog";

type FilterType = "all" | "expenses" | "incomes";

/** The tab is a server-side `type` filter, so the rows, the count and the
 *  pager all describe the same set. */
const filterTypes: Record<FilterType, TransactionType | undefined> = {
  all: undefined,
  expenses: "expense",
  incomes: "income",
};

/**
 * A row as displayed. Either a real transaction, or a synthesized "transfer"
 * row standing in for a matched expense/income pair, which the API returns
 * separately rather than as a transaction.
 */
type Transaction = Omit<WireTransaction, "type"> & {
  type: WireTransaction["type"] | "transfer";
  transferPair?: TransferPair;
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

interface TransactionListProps {
  startDate?: string;
  endDate?: string;
  accountId?: string | null;
  trackerId?: string;
}

export default function TransactionList({
  startDate,
  endDate,
  accountId,
  trackerId,
}: TransactionListProps) {
  const { confirm, dialogProps } = useConfirm();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [_deletingType, setDeletingType] = useState<"expense" | "income" | null>(null);
  const [deleteDialogTransaction, setDeleteDialogTransaction] = useState<WireTransaction | null>(
    null,
  );
  const [isClearingAll, setIsClearingAll] = useState(false);
  const [filter, setFilter] = useState<FilterType>("all");

  // AI settings
  const [showAiNudge, setShowAiNudge] = useState(false);
  const [isRecategorizing, setIsRecategorizing] = useState(false);
  const [recategorizeMessage, setRecategorizeMessage] = useState<string | null>(null);

  // Offer to set AI categorization up when the tracker has not enabled it.
  useEffect(() => {
    let cancelled = false;
    api
      .get<TrackerSettings>("/api/tracker-settings")
      .then((settings) => {
        if (!cancelled) setShowAiNudge(!settings.aiEnabled);
      })
      .catch(() => {
        // The nudge is optional; failing to read settings just hides it.
      });
    return () => {
      cancelled = true;
    };
  }, [trackerId]);

  // Pagination state
  const {
    transactions,
    aiEnabled,
    totalCount,
    totalPages,
    currentPage,
    setCurrentPage,
    filters,
    applyFilters,
    isLoading,
    error,
    refetch: fetchTransactions,
  } = useTransactions({
    accountId,
    type: filterTypes[filter],
    initialFilters: {
      search: "",
      categories: [],
      sortBy: "date",
      sortOrder: "desc",
      dateRange:
        startDate && endDate ? { from: new Date(startDate), to: new Date(endDate) } : undefined,
      aiCategorized: false,
    },
  });

  // The date range lives in the layout header, so it arrives as a prop rather
  // than through the filter panel.
  useEffect(() => {
    applyFilters({
      ...filters,
      dateRange:
        startDate && endDate ? { from: new Date(startDate), to: new Date(endDate) } : undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  // Edit state
  const [editingTransaction, setEditingTransaction] = useState<WireTransaction | null>(null);
  const [showEditRecurringDialog, setShowEditRecurringDialog] = useState(false);
  const [selectedEditMode, setSelectedEditMode] = useState<EditMode>("single");
  const [showEditModal, setShowEditModal] = useState(false);

  // New edit/delete modal state (for simple transactions)
  const [showEditTransactionModal, setShowEditTransactionModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState<WireTransaction | null>(null);
  const [convertingTransaction, setConvertingTransaction] = useState<WireTransaction | null>(null);
  const [showConversionModal, setShowConversionModal] = useState(false);

  const [selectedTransferPair, setSelectedTransferPair] = useState<TransferPair | null>(null);
  const [showTransferDialog, setShowTransferDialog] = useState(false);

  const [undoToast, setUndoToast] = useState<{
    transactionId: string;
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
    emit("transactions-changed");
  };

  const handleCategoryChange = async (transaction: Transaction, newCategory: string) => {
    const previous = transaction.category;
    await fetchTransactions();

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
    const { transactionId, previousCategory } = undoToast;

    try {
      await api.patch(`/api/transactions/${transactionId}`, { category: previousCategory });
      await fetchTransactions();
    } catch (err) {
      toast.error(errorMessage(err, "Could not undo the change"));
    }

    setUndoToast(null);
  };

  const executeDelete = async (
    id: string,
    type: "expense" | "income",
    mode: DeleteMode = "single",
  ) => {
    setDeletingId(id);
    setDeletingType(type);

    try {
      await api.delete(`/api/transactions/${id}?mode=${mode}`);
      await fetchTransactions();
      emit("transactions-changed");
    } catch (err) {
      toast.error(errorMessage(err, `Could not delete the ${type}`));
    } finally {
      setDeletingId(null);
      setDeletingType(null);
    }
  };

  const handleDeleteClick = (transaction: Transaction) => {
    // Transfer rows are synthesized for display and are unlinked, not deleted.
    if (transaction.type === "transfer") return;
    const target = transaction as WireTransaction;
    if (target.recurringId) {
      setDeleteDialogTransaction(target);
    } else {
      setTransactionToDelete(target);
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
    if (transaction.type === "transfer") return;
    const target = transaction as WireTransaction;
    setEditingTransaction(target);

    if (target.recurringId) {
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
    // A transfer row is a display artefact, not something to convert.
    if (transaction.type === "transfer") return;
    setConvertingTransaction(transaction as WireTransaction);
    setShowConversionModal(true);
  };

  const handleConversionSuccess = () => {
    fetchTransactions();
    emit("recurring-changed");
  };

  const handleClearAllData = async () => {
    if (
      !(await confirm({
        title: "Delete every transaction?",
        description:
          "This removes every expense, income and recurring series in this tracker, and cannot be undone.",
        confirmLabel: "Delete everything",
        destructive: true,
      }))
    ) {
      return;
    }

    setIsClearingAll(true);
    try {
      await api.post("/api/admin/clear-data");
      await fetchTransactions();
      emit("transactions-changed");
      toast.success("Every transaction and recurring series in this tracker was deleted.");
    } catch (err) {
      toast.error(errorMessage(err, "Could not clear the data"));
    } finally {
      setIsClearingAll(false);
    }
  };

  const handleRecategorize = async () => {
    setIsRecategorizing(true);
    setRecategorizeMessage(null);
    const transactionIds = transactions
      .filter((t: Transaction) => t.type !== "transfer")
      .map((t) => t.id);
    try {
      const { results, aiStatus } = await api.post<CategorizeResponse>("/api/ai/categorize", {
        transactionIds,
      });
      const byAi = results.filter((r) => r.source === "ai").length;
      setRecategorizeMessage(
        aiStatus === "failed"
          ? `AI unavailable: ${results.length} categorized without it and marked for review.`
          : `Categorized ${byAi} with AI, ${results.length - byAi} from rules, history or keywords.`,
      );
      await fetchTransactions();
    } catch (err) {
      setRecategorizeMessage(errorMessage(err, "Re-categorization failed"));
    } finally {
      setIsRecategorizing(false);
    }
  };

  const getCategoryLabel = (transaction: Transaction) => {
    if (transaction.type === "transfer") return "Transfer";
    if (transaction.type === "expense") {
      return expenseCategoryLabels[transaction.category] || transaction.category;
    }
    return incomeCategoryLabels[transaction.category] || transaction.category;
  };

  // Group transactions by month/year for section headers
  const groupTransactionsByMonth = (transactions: Transaction[]) => {
    const groups: { [key: string]: Transaction[] } = {};

    transactions.forEach((transaction) => {
      const date = new Date(transaction.date);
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
    return formatDate(date, "long").replace(/^\d+\.\s*/, "");
  };

  // The type and category filters are applied by the server, so this page is
  // already the rows to render -- filtering again here would leave the count
  // and the pager describing a different set than the list.
  const groupedTransactions = groupTransactionsByMonth(transactions);
  const sortedKeys = Object.keys(groupedTransactions).sort((a, b) => b.localeCompare(a));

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
                    Showing {transactions.length} of {totalCount} transactions
                  </>
                ) : (
                  "All your expenses and income in one place"
                )}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                value={filter}
                onValueChange={(value) => {
                  setFilter(value as FilterType);
                  setCurrentPage(1);
                }}
              >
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
                  disabled={isRecategorizing || transactions.length === 0}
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
            onFiltersChange={applyFilters}
            dateRange={filters.dateRange}
            aiEnabled={aiEnabled}
          />
        </CardHeader>
        <CardContent>
          {recategorizeMessage && (
            <div
              className={`mb-4 flex items-center gap-2 rounded-md px-4 py-3 text-sm ${
                recategorizeMessage.includes("failed")
                  ? "border border-destructive/20 bg-destructive/10 text-destructive"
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
            <div className="mb-4 flex items-center gap-2 rounded-md border border-primary/20 bg-primary/10 px-4 py-2 text-sm">
              <span>
                Category changed to{" "}
                <span className="font-medium">
                  {getCategoryEmoji(undoToast.newCategory)}{" "}
                  {getCategoryLabel({
                    category: undoToast.newCategory,
                    type: "expense",
                  } as Transaction)}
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
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              <span className="ml-2 text-muted-foreground">Loading transactions...</span>
            </div>
          ) : error ? (
            <div className="rounded-md border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground">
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
                  <h3 className="mb-3 px-1 text-sm font-semibold text-muted-foreground">
                    {formatMonthHeader(monthKey)}
                  </h3>

                  {/* Desktop table view */}
                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b">
                          <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                            Date
                          </th>
                          {showAccountColumn && (
                            <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                              Account
                            </th>
                          )}
                          <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                            Description
                          </th>
                          <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                            Merchant
                          </th>
                          <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                            Category
                          </th>
                          <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                            Confidence
                          </th>
                          <th className="px-2 py-2 text-left text-sm font-medium text-muted-foreground">
                            Type
                          </th>
                          <th className="px-2 py-2 text-right text-sm font-medium text-muted-foreground">
                            Amount
                          </th>
                          <th className="w-[100px]"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {groupedTransactions[monthKey].map((transaction) => (
                          <tr
                            key={`${transaction.type}-${transaction.recurringId || "0"}-${transaction.id}`}
                            className={`border-b last:border-0 ${transaction.type === "transfer" ? "cursor-pointer hover:bg-accent/50" : ""}`}
                            onClick={
                              transaction.type === "transfer"
                                ? () => handleTransferClick(transaction)
                                : undefined
                            }
                          >
                            <td className="px-2 py-3">
                              <span className="font-medium">{formatDate(transaction.date)}</span>
                            </td>
                            {showAccountColumn && (
                              <td className="px-2 py-3">
                                {transaction.type === "transfer" ? (
                                  <div className="flex items-center gap-1">
                                    <Badge variant="outline" className="text-xs">
                                      {transaction.transferPair?.fromAccountName ||
                                        transaction.accountName ||
                                        "-"}
                                    </Badge>
                                    <ArrowLeftRight className="h-3 w-3 text-muted-foreground" />
                                    <Badge variant="outline" className="text-xs">
                                      {transaction.transferPair?.toAccountName || "-"}
                                    </Badge>
                                  </div>
                                ) : (
                                  <Badge variant="outline" className="text-xs">
                                    {transaction.accountName || (
                                      <span className="text-muted-foreground">-</span>
                                    )}
                                  </Badge>
                                )}
                              </td>
                            )}
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <div className="flex items-center gap-1.5">
                                  <ArrowLeftRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                  <span className="font-medium">{transaction.description}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                                </div>
                              ) : (
                                transaction.description
                              )}
                            </td>
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <span className="text-sm text-muted-foreground">-</span>
                              ) : transaction.merchant ? (
                                <div className="flex items-center gap-2">
                                  <MerchantIcon
                                    name={transaction.merchant.name}
                                    logoUrl={transaction.merchant.logoUrl}
                                    size="sm"
                                  />
                                  <span className="text-sm">{transaction.merchant.name}</span>
                                </div>
                              ) : (
                                <span className="text-sm text-muted-foreground">-</span>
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
                                      className="cursor-pointer transition-colors hover:bg-secondary/80"
                                    >
                                      {getCategoryEmoji(transaction.category)}{" "}
                                      {getCategoryLabel(transaction)}
                                    </Badge>
                                  </CategorySwitcher>
                                ) : (
                                  <Badge variant="outline">{getCategoryLabel(transaction)}</Badge>
                                )}
                                {transaction.categorySource &&
                                  transaction.categorySource !== "keyword" && (
                                    <span
                                      className={`text-[10px] font-medium tracking-wider uppercase ${
                                        transaction.categorySource === "manual"
                                          ? "text-blue-500 dark:text-blue-400"
                                          : transaction.categorySource === "ai"
                                            ? "text-purple-500 dark:text-purple-400"
                                            : "text-orange-500 dark:text-orange-400"
                                      }`}
                                      title={
                                        transaction.categorySource === "manual"
                                          ? "Manually set — will never be overridden"
                                          : transaction.categorySource === "ai"
                                            ? "Set by AI categorization"
                                            : "Inherited from merchant category"
                                      }
                                    >
                                      {transaction.categorySource === "manual"
                                        ? "M"
                                        : transaction.categorySource === "ai"
                                          ? "AI"
                                          : "MCH"}
                                    </span>
                                  )}
                              </div>
                            </td>
                            <td className="px-2 py-3">
                              {transaction.ai?.confidence != null ? (
                                <span
                                  className={`inline-flex cursor-help items-center gap-0.5 text-[11px] font-medium ${
                                    transaction.ai?.confidence >= 0.8
                                      ? "text-green-600 dark:text-green-400"
                                      : transaction.ai?.confidence >= 0.5
                                        ? "text-yellow-600 dark:text-yellow-400"
                                        : "text-red-500 dark:text-red-400"
                                  }`}
                                  title={transaction.ai?.reason || undefined}
                                >
                                  <Sparkles className="h-3 w-3" />
                                  {Math.round(transaction.ai?.confidence * 100)}%
                                </span>
                              ) : (
                                <span className="text-sm text-muted-foreground">-</span>
                              )}
                            </td>
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <Badge variant="outline" className="gap-1">
                                  <ArrowLeftRight className="h-3 w-3" />
                                  Transfer
                                </Badge>
                              ) : transaction.recurringId ? (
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
                                {formatCurrency(Math.abs(transaction.amount))}
                              </span>
                            </td>
                            <td className="px-2 py-3">
                              {transaction.type === "transfer" ? (
                                <div className="flex items-center justify-end">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-primary"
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
                                  {!transaction.recurringId && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-muted-foreground hover:text-primary"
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
                                    className="h-8 w-8 text-muted-foreground hover:text-primary"
                                    onClick={() => handleEditClick(transaction)}
                                    aria-label={`Edit ${transaction.description}`}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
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
                        key={`${transaction.type}-${transaction.recurringId || "0"}-${transaction.id}`}
                        className={`flex flex-col gap-2 rounded-lg border p-3 ${transaction.type === "transfer" ? "cursor-pointer border-blue-300 hover:bg-accent/50 dark:border-blue-700" : ""}`}
                        {...(transaction.type === "transfer" && {
                          role: "button",
                          tabIndex: 0,
                          "aria-label": `Transfer details: ${transaction.description}`,
                          onClick: () => handleTransferClick(transaction),
                          onKeyDown: (e: KeyboardEvent) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleTransferClick(transaction);
                            }
                          },
                        })}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {transaction.type === "transfer" && (
                                <ArrowLeftRight className="mr-1 inline-block h-3.5 w-3.5 text-muted-foreground" />
                              )}
                              {transaction.description}
                            </p>
                            {transaction.type === "transfer" ? (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {transaction.transferPair?.fromAccountName} →{" "}
                                {transaction.transferPair?.toAccountName}
                              </p>
                            ) : transaction.merchant ? (
                              <div className="mt-0.5 flex items-center gap-1.5">
                                <MerchantIcon
                                  name={transaction.merchant.name}
                                  logoUrl={transaction.merchant.logoUrl}
                                  size="sm"
                                />
                                <span className="text-xs text-muted-foreground">
                                  {transaction.merchant.name}
                                </span>
                              </div>
                            ) : null}
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {formatDate(transaction.date)}
                            </p>
                            {showAccountColumn &&
                              transaction.type !== "transfer" &&
                              transaction.accountName && (
                                <Badge variant="outline" className="mt-1 text-xs">
                                  {transaction.accountName}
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
                              {formatCurrency(Math.abs(transaction.amount))}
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
                                  className="cursor-pointer text-xs transition-colors hover:bg-secondary/80"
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
                            {transaction.categorySource &&
                              transaction.categorySource !== "keyword" && (
                                <span
                                  className={`text-[10px] font-medium tracking-wider uppercase ${
                                    transaction.categorySource === "manual"
                                      ? "text-blue-500 dark:text-blue-400"
                                      : transaction.categorySource === "ai"
                                        ? "text-purple-500 dark:text-purple-400"
                                        : "text-orange-500 dark:text-orange-400"
                                  }`}
                                  title={
                                    transaction.categorySource === "manual"
                                      ? "Manually set — will never be overridden"
                                      : transaction.categorySource === "ai"
                                        ? "Set by AI categorization"
                                        : "Inherited from merchant category"
                                  }
                                >
                                  {transaction.categorySource === "manual"
                                    ? "M"
                                    : transaction.categorySource === "ai"
                                      ? "AI"
                                      : "MCH"}
                                </span>
                              )}
                            {transaction.ai?.confidence != null && (
                              <span
                                className={`inline-flex cursor-help items-center gap-0.5 text-[11px] font-medium ${
                                  transaction.ai?.confidence >= 0.8
                                    ? "text-green-600 dark:text-green-400"
                                    : transaction.ai?.confidence >= 0.5
                                      ? "text-yellow-600 dark:text-yellow-400"
                                      : "text-red-500 dark:text-red-400"
                                }`}
                                title={transaction.ai?.reason || undefined}
                              >
                                <Sparkles className="h-3 w-3" />
                                {Math.round(transaction.ai?.confidence * 100)}%
                              </span>
                            )}
                            {transaction.type === "transfer" ? (
                              <Badge variant="outline" className="gap-1 text-xs">
                                <ArrowLeftRight className="h-3 w-3" />
                                Transfer
                              </Badge>
                            ) : transaction.recurringId ? (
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
                              {!transaction.recurringId && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-primary"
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
                                className="h-8 w-8 text-muted-foreground hover:text-primary"
                                onClick={() => handleEditClick(transaction)}
                                aria-label={`Edit ${transaction.description}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-destructive"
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
                  <span className="text-sm text-muted-foreground">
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
        entry={editingTransaction}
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

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
