import { useApi } from "@/hooks/useApi";
import type { BudgetDetail, BudgetSummary } from "@/shared/types";

export const budgetEvents = ["transactions-changed", "tracker-changed"] as const;

/** The tracker's budgets with where each stands. */
export function useBudgets() {
  const { data, ...rest } = useApi<BudgetSummary[]>("/api/budgets", { refreshOn: budgetEvents });
  return { budgets: data ?? [], ...rest };
}

/** One budget with its gift list and counted bookings. */
export function useBudget(id: string) {
  return useApi<BudgetDetail>(`/api/budgets/${id}`, { refreshOn: budgetEvents });
}
