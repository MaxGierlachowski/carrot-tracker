import { useCallback, useEffect, useRef, useState } from "react";

import type { FilterState } from "@/components/react/TransactionFilters";
import { api, errorMessage } from "@/lib/api-client";
import { onAppEvent } from "@/lib/events";
import { toDateString } from "@/lib/format";
import type { Id, Transaction, TransactionType, TransferPair } from "@/shared/types";

/**
 * A row as the list route returns it: a transaction, or a single row standing
 * in for a matched transfer pair whose two legs are hidden.
 */
export type TransactionRow = Omit<Transaction, "type"> & {
  type: Transaction["type"] | "transfer";
  transferPair?: TransferPair;
};

/** What `GET /api/transactions` answers with. */
export interface TransactionPage {
  data: TransactionRow[];
  total: number;
  page: number;
  perPage: number;
  transferPairs?: TransferPair[];
  aiEnabled: boolean;
}

export interface UseTransactionsOptions {
  accountId?: Id | null;
  /** The All / Expenses / Incomes tab, applied by the server so the count and
   *  the pager describe the same set as the rows. */
  type?: TransactionType;
  pageSize?: number;
  initialFilters: FilterState;
}

/** True when two filter states would produce the same request. */
export function sameFilters(a: FilterState, b: FilterState): boolean {
  const sameDate = (x: Date | undefined, y: Date | undefined) => x?.getTime() === y?.getTime();
  return (
    a.search === b.search &&
    a.sortBy === b.sortBy &&
    a.sortOrder === b.sortOrder &&
    a.aiCategorized === b.aiCategorized &&
    a.categories.length === b.categories.length &&
    a.categories.every((c, i) => c === b.categories[i]) &&
    sameDate(a.dateRange?.from, b.dateRange?.from) &&
    sameDate(a.dateRange?.to, b.dateRange?.to)
  );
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
  type,
  pageSize = 20,
  initialFilters,
}: UseTransactionsOptions) {
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [transferPairs, setTransferPairs] = useState<TransferPair[]>([]);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /**
   * Responses can arrive out of order -- the account switcher hydrates late and
   * changes the filters while the first, unfiltered request is still in flight,
   * and whichever landed last used to win. Only the newest request may write.
   */
  const requestId = useRef(0);
  const appliedFilters = useRef(initialFilters);

  const fetchTransactions = useCallback(async () => {
    const id = ++requestId.current;
    setIsLoading(true);
    setError(null);
    try {
      const page = await api.get<TransactionPage>("/api/transactions", {
        page: currentPage,
        perPage: pageSize,
        type,
        startDate: filters.dateRange?.from ? toDateString(filters.dateRange.from) : undefined,
        endDate: filters.dateRange?.to ? toDateString(filters.dateRange.to) : undefined,
        search: filters.search || undefined,
        category: filters.categories.length ? filters.categories.join(",") : undefined,
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
        accountId: accountId ?? undefined,
        aiCategorized: filters.aiCategorized ? "true" : undefined,
      });

      if (id !== requestId.current) return;
      setTransactions(page.data ?? []);
      setTransferPairs(page.transferPairs ?? []);
      setAiEnabled(Boolean(page.aiEnabled));
      setTotalCount(page.total ?? 0);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(errorMessage(err, "Failed to load transactions"));
      setTransactions([]);
    } finally {
      if (id === requestId.current) setIsLoading(false);
    }
  }, [accountId, type, currentPage, pageSize, filters]);

  useEffect(() => {
    void fetchTransactions();
  }, [fetchTransactions]);

  // Another island created, edited or removed something.
  useEffect(
    () => onAppEvent(["transactions-changed", "recurring-changed"], () => void fetchTransactions()),
    [fetchTransactions],
  );

  /**
   * Changing a filter returns to the first page; staying put could land the
   * user on a page that no longer exists. An unchanged filter set is ignored:
   * both the filter panel and the page header announce their state on mount,
   * and each new-but-equal object used to cost another round trip.
   */
  const applyFilters = useCallback((next: FilterState) => {
    if (sameFilters(appliedFilters.current, next)) return;
    appliedFilters.current = next;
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
