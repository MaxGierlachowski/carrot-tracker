import { useEffect, useState } from "react";

import { onAppEvent } from "@/lib/events";
import { type Filters, readFilters } from "@/lib/filters";

/**
 * The dashboard filters from the URL, kept current as the FilterBar changes
 * them. Pass the server-rendered values as `initial` so the first client render
 * matches the HTML.
 */
export function useFilters(initial?: Partial<Filters>): Filters {
  const [filters, setFilters] = useState<Filters>(() =>
    typeof window === "undefined"
      ? { accountId: null, isExplicitAll: false, ...initial }
      : readFilters(window.location.search),
  );

  useEffect(
    () => onAppEvent(["filters-changed"], () => setFilters(readFilters(window.location.search))),
    [],
  );

  return filters;
}
