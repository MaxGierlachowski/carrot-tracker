import { useState } from "react";

import { useApi } from "@/hooks/useApi";
import type {
  CategoryStatus,
  Id,
  MonthTotals,
  Transaction,
  TransactionType,
  TransferPair,
} from "@/shared/types";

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
  /** Totals of the whole filtered set per `YYYY-MM`, for month headers. */
  monthTotals?: Record<string, MonthTotals>;
}

export type ListType = TransactionType | "transfer";
export type SortField = "date" | "amount" | "description" | "confidence";

/** The list's filters. Parameter names match `transactionQuery` on the server. */
export interface TransactionQuery {
  startDate?: string;
  endDate?: string;
  accountId?: Id | null;
  type?: ListType;
  search?: string;
  category?: string;
  categoryStatus?: CategoryStatus;
  aiCategorized?: boolean;
  sortBy?: SortField;
  sortOrder?: "asc" | "desc";
}

/**
 * The query string of `GET /api/transactions`. "All accounts" (null) and an
 * unset AI filter are left out rather than sent as empty values.
 */
export function listParams(query: TransactionQuery, page: number, perPage: number) {
  return {
    ...query,
    accountId: query.accountId ?? undefined,
    aiCategorized: query.aiCategorized ? "true" : undefined,
    page,
    perPage,
  };
}

/** The page to show: the one picked for this query, or page one for a new query. */
export function currentPage(state: { key: string; page: number }, key: string): number {
  return state.key === key ? state.page : 1;
}

/** At least one page, so "Page 1 of 1" holds for an empty list. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/**
 * One page of transactions for a query. Changing the query returns to page
 * one; staying put could land on a page that no longer exists. Refetches when
 * another island changes transactions or series.
 */
export function useTransactions(query: TransactionQuery, { pageSize = 20 } = {}) {
  const key = JSON.stringify(query);
  const [pageState, setPageState] = useState({ key, page: 1 });
  const page = currentPage(pageState, key);

  const { data, error, isLoading, isRefreshing, refetch } = useApi<TransactionPage>(
    "/api/transactions",
    {
      params: listParams(query, page, pageSize),
      refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
    },
  );

  const total = data?.total ?? 0;
  return {
    transactions: data?.data ?? [],
    aiEnabled: Boolean(data?.aiEnabled),
    monthTotals: data?.monthTotals ?? {},
    total,
    page,
    pageSize,
    totalPages: pageCount(total, pageSize),
    setPage: (next: number) => setPageState({ key, page: next }),
    isLoading,
    isRefreshing,
    error,
    refetch,
  };
}
