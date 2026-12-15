import { useApi } from "@/hooks/useApi";
import type { Summary } from "@/shared/types";

export interface SummaryFilters {
  startDate?: string;
  endDate?: string;
  accountId?: string | null;
}

/**
 * Totals for a period and account. No range means all time. Refreshes when a
 * transaction or a series changes, since series materialize into the totals.
 */
export function useSummary({ startDate, endDate, accountId }: SummaryFilters = {}) {
  const { data, ...rest } = useApi<Summary>("/api/summary", {
    params: { startDate, endDate, accountId },
    refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
  });
  return { summary: data, ...rest };
}
