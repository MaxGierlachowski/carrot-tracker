import { useApi } from "@/hooks/useApi";
import type { RecurringSuggestion, RecurringTemplate, UpcomingPayment } from "@/shared/types";

const refreshOn = ["recurring-changed", "transactions-changed", "tracker-changed"] as const;

/** Every recurring series of the tracker, both directions. */
export function useRecurringSeries() {
  const { data, ...rest } = useApi<RecurringTemplate[]>("/api/recurring", { refreshOn });
  return { series: data ?? [], ...rest };
}

/** Payments the series expect in the next `days` days, soonest first. */
export function useUpcomingPayments(days = 30) {
  const { data, ...rest } = useApi<UpcomingPayment[]>("/api/recurring/upcoming", {
    params: { days },
    refreshOn,
  });
  return { upcoming: data ?? [], ...rest };
}

/** Payments that repeat in the history but are no series yet. */
export function useRecurringSuggestions() {
  const { data, ...rest } = useApi<RecurringSuggestion[]>("/api/recurring/suggestions", {
    refreshOn,
  });
  return { suggestions: data ?? [], ...rest };
}
