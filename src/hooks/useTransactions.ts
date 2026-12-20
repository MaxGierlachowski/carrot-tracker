import { useState } from "react";

import { useApi } from "@/hooks/useApi";
import {
  currentPage,
  listParams,
  pageCount,
  type TransactionPage,
  type TransactionQuery,
} from "@/lib/transactionQuery";

export {
  currentPage,
  listParams,
  type ListType,
  pageCount,
  type SortField,
  type TransactionPage,
  type TransactionQuery,
  type TransactionRow,
} from "@/lib/transactionQuery";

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
