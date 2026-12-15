import { useEffect, useState } from "react";

import { onAppEvent } from "@/lib/events";

import { filterQuery } from "./nav";

/**
 * The filter query string to carry between pages. The server-rendered value
 * comes in as a prop; afterwards the URL is read again whenever the filters
 * change or a view transition lands on a new page.
 */
export function useFilterQuery(initial: string): string {
  const [query, setQuery] = useState(initial);
  useEffect(() => {
    const read = () => setQuery(filterQuery(window.location.search));
    read();
    document.addEventListener("astro:page-load", read);
    const off = onAppEvent(["filters-changed"], read);
    return () => {
      document.removeEventListener("astro:page-load", read);
      off();
    };
  }, []);
  return query;
}
