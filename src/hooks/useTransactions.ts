import { useCallback, useEffect, useState } from "react";

import type { FilterState } from "@/components/react/TransactionFilters";
import { api, errorMessage } from "@/lib/api-client";
import { onAppEvent } from "@/lib/events";
import { toDateString } from "@/lib/format";
import type { Id, Transaction, TransferPair } from "@/shared/types";

/** What `GET /api/transactions` answers with. */
export interface TransactionPage {
  data: Transaction[];
  total: number;
  page: number;
  perPage: number;
  transferPairs?: TransferPair[];
  aiEnabled: boolean;
}

export interface UseTransactionsOptions {
  accountId?: Id | null;
  pageSize?: number;
  initialFilters: FilterState;
}

/**
 * Loads a page of transactions and keeps it in step with the filters, the
 * current page, and changes made elsewhere on the dashboard.
 *
 * Separated from the list component so the query contract lives in one place:
 * the parameter names here have to match `transactionQuery` on the server, and
 * when they were built inline they had already drifted -- the list sent `limit`
 * where the route reads `perPage`, so the page size was silently ignored and
 * every page returned the server's default of 50 rows instead of 20.
 */
export function useTransactions({
  accountId,
  pageSize = 20,
  initialFilters,
}: UseTransactionsOptions) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [transferPairs, setTransferPairs] = useState<TransferPair[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTransactions = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const page = await api.get<TransactionPage>("/api/transactions", {
        page: currentPage,
        perPage: pageSize,
        startDate: filters.dateRange?.from ? toDateString(filters.dateRange.from) : undefined,
        endDate: filters.dateRange?.to ? toDateString(filters.dateRange.to) : undefined,
        search: filters.search || undefined,
        // The route filters by a single category; the rest are applied here.
        category: filters.categories[0],
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        accountId: accountId ?? undefined,
        aiCategorized: filters.aiCategorized ? "true" : undefined,
      });

      setTransactions(page.data ?? []);
      setTransferPairs(page.transferPairs ?? []);
      setAiEnabled(Boolean(page.aiEnabled));
      setTotalCount(page.total ?? 0);
    } catch (err) {
      setError(errorMessage(err, "Failed to load transactions"));
      setTransactions([]);
    } finally {
      setIsLoading(false);
    }
  }, [accountId, currentPage, pageSize, filters]);

  useEffect(() => {
    void fetchTransactions();
  }, [fetchTransactions]);

  // Another island created, edited or removed something.
  useEffect(
    () => onAppEvent(["transactions-changed", "recurring-changed"], () => void fetchTransactions()),
    [fetchTransactions],
  );

  /** Changing a filter returns to the first page; staying put could land the
   *  user on a page that no longer exists. */
  const applyFilters = useCallback((next: FilterState) => {
    setFilters(next);
    setCurrentPage(1);
  }, []);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return {
    transactions,
    transferPairs,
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
  };
}
