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

/** The previous period of the same length, as `/api/summary?compare=previous` adds it. */
export type PreviousSummary = Summary & { startDate: string; endDate: string };

type ComparisonBody = { data: Summary; previous?: PreviousSummary } | Summary;

/**
 * Totals for a period and for the equally long period before it, for the
 * KPI trends. Without a range there is nothing to compare: the route answers
 * the bare summary and `previous` is undefined.
 */
export function useSummaryComparison({ startDate, endDate, accountId }: SummaryFilters = {}) {
  const hasRange = Boolean(startDate && endDate);
  const { data, ...rest } = useApi<ComparisonBody>("/api/summary", {
    params: { startDate, endDate, accountId, compare: hasRange ? "previous" : undefined },
    refreshOn: ["transactions-changed", "recurring-changed", "tracker-changed"],
  });
  const isWrapped = data !== undefined && "data" in data;
  return {
    summary: isWrapped ? data.data : data,
    previous: isWrapped ? data.previous : undefined,
    ...rest,
  };
}
