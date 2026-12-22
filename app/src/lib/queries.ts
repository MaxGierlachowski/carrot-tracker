/**
 * Server data for the screens, through TanStack Query: cached per tracker,
 * refetched when a screen comes back into focus or after a change.
 */
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";

import type { Filters } from "@/lib/filters";
import { supportPollMs } from "@/lib/support";
import { listParams, type TransactionPage, type TransactionQuery } from "@/lib/transactionQuery";
import type {
  Account,
  BudgetCheck,
  BudgetDetail,
  BudgetSummary,
  Category,
  CategoryTotal,
  RecurringTemplate,
  Summary,
  SupportMessage,
  Tracker,
  Transaction,
  TransactionType,
  Trip,
  TripTotals,
  UpcomingPayment,
} from "@/shared/types";

import { api } from "./api";

const PAGE_SIZE = 30;

export function useTrackers() {
  return useQuery({
    queryKey: ["trackers"],
    queryFn: () => api.get<{ data: Tracker[]; currentTrackerId: string | null }>("/api/trackers"),
  });
}

export function useSummary({ startDate, endDate, accountId }: Filters) {
  return useQuery({
    queryKey: ["summary", startDate, endDate, accountId],
    queryFn: () => api.get<Summary>("/api/summary", { startDate, endDate, accountId }),
    placeholderData: keepPreviousData,
  });
}

export function useTransactionList(query: TransactionQuery) {
  return useInfiniteQuery({
    queryKey: ["transactions", query],
    queryFn: ({ pageParam }) =>
      api.get<TransactionPage>("/api/transactions", listParams(query, pageParam, PAGE_SIZE)),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.perPage < last.total ? last.page + 1 : undefined),
  });
}

export function useCategories(type?: TransactionType) {
  return useQuery({
    queryKey: ["categories", type],
    queryFn: () => api.get<Category[]>("/api/categories", { type }),
    staleTime: 5 * 60_000,
  });
}

export function useAccounts() {
  return useQuery({
    queryKey: ["accounts"],
    queryFn: () => api.get<Account[]>("/api/accounts"),
    staleTime: 5 * 60_000,
  });
}

export function useUpcoming(days = 14) {
  return useQuery({
    queryKey: ["upcoming", days],
    queryFn: () => api.get<UpcomingPayment[]>("/api/recurring/upcoming", { days }),
  });
}

export function useSpendingByCategory({ startDate, endDate, accountId }: Filters) {
  return useQuery({
    queryKey: ["by-category", startDate, endDate, accountId],
    queryFn: () =>
      api.get<{ categories: CategoryTotal[]; total: number }>("/api/statistics/by-category", {
        startDate,
        endDate,
        accountId,
      }),
    placeholderData: keepPreviousData,
  });
}

export function useRecurring() {
  return useQuery({
    queryKey: ["recurring"],
    queryFn: () => api.get<RecurringTemplate[]>("/api/recurring"),
  });
}

/** The tracker the session works in, with the user's role in it. */
export function useCurrentTracker() {
  const { data, ...rest } = useTrackers();
  const tracker = data?.data.find((t) => t.id === data.currentTrackerId) ?? null;
  return { ...rest, tracker, isOwner: tracker?.role === "owner" };
}

export function useTrips() {
  return useQuery({
    queryKey: ["trips"],
    queryFn: async () => {
      const [trips, totals] = await Promise.all([
        api.get<Trip[]>("/api/trips"),
        api.get<TripTotals[]>("/api/trips/totals"),
      ]);
      return { trips, totals };
    },
  });
}

export function useTrip(id: string) {
  return useQuery({
    queryKey: ["trips", id],
    queryFn: () => api.get<{ trip: Trip; transactions: Transaction[] }>(`/api/trips/${id}`),
  });
}

export function useBudgets() {
  return useQuery({
    queryKey: ["budgets"],
    queryFn: () => api.get<BudgetSummary[]>("/api/budgets"),
  });
}

export function useBudget(id: string) {
  return useQuery({
    queryKey: ["budgets", id],
    queryFn: () => api.get<BudgetDetail>(`/api/budgets/${id}`),
  });
}

/** Bookings that came in and may belong to a budget, for the overview. */
export function usePendingBudgets() {
  return useQuery({
    queryKey: ["budgets", "pending"],
    queryFn: () => api.get<BudgetCheck>("/api/budgets/pending"),
  });
}

/** Whether this server offers the support chat. */
export function useHasSupport() {
  return useQuery({
    queryKey: ["support", "status"],
    queryFn: async () => (await api.get<{ enabled: boolean }>("/api/support/status")).enabled,
    staleTime: 5 * 60_000,
  });
}

export function useSupportMessages() {
  return useQuery({
    queryKey: ["support", "messages"],
    queryFn: () => api.get<SupportMessage[]>("/api/support/messages"),
    refetchInterval: supportPollMs,
  });
}
