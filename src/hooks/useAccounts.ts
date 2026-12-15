import { useApi } from "@/hooks/useApi";
import type { Account } from "@/shared/types";

/** The current tracker's accounts. Refreshes on `accounts-changed` and `tracker-changed`. */
export function useAccounts() {
  const { data, ...rest } = useApi<Account[]>("/api/accounts", {
    refreshOn: ["accounts-changed", "tracker-changed"],
  });
  return { accounts: data ?? [], ...rest };
}
