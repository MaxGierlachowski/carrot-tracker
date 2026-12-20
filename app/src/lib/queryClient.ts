import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";

import { ApiError } from "@/lib/api-client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // A 401 or a validation error will not fix itself by asking again.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400) && count < 2,
    },
  },
});

// Refetch stale data when the app comes back to the foreground, as a browser tab does.
AppState.addEventListener("change", (status) => focusManager.setFocused(status === "active"));

/** After a booking or series changed: everything that shows money is stale. */
export function invalidateMoney() {
  return queryClient.invalidateQueries({
    predicate: ({ queryKey }) =>
      [
        "summary",
        "transactions",
        "upcoming",
        "by-category",
        "recurring",
        "statistics",
        "budgets",
        "trips",
      ].includes(String(queryKey[0])),
  });
}
