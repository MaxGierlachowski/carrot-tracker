/**
 * The period and account shown on Overview, Transactions and Statistics: one
 * choice for all three tabs, as the web keeps it in the URL across pages.
 */
import { useSyncExternalStore } from "react";

import { type DateRangeValue, type Filters, rangePresets } from "@/lib/filters";
import { toDateString } from "@/lib/format";

export function rangeFilters(range: DateRangeValue | undefined) {
  return range ? { startDate: toDateString(range.from), endDate: toDateString(range.to) } : {};
}

const thisMonth = (): Filters => ({ ...rangeFilters(rangePresets[0].range()), accountId: null });

let current = thisMonth();
const listeners = new Set<() => void>();

export function setFilters(next: Partial<Filters>) {
  current = { ...current, ...next };
  listeners.forEach((listener) => listener());
}

export function setRange(range: DateRangeValue | undefined) {
  setFilters({ startDate: undefined, endDate: undefined, ...rangeFilters(range) });
}

/** Back to this month and all accounts, e.g. after switching tracker or signing out. */
export function resetFilters() {
  current = thisMonth();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFilters(): Filters {
  return useSyncExternalStore(subscribe, () => current);
}
