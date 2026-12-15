import { Wallet } from "lucide-react";
import { useEffect } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAccounts } from "@/hooks/useAccounts";
import { ALL_ACCOUNTS_VALUE, resolveAccountSelection, setAccountFilter } from "@/lib/filters";
import { cn } from "@/lib/utils";

interface AccountSwitcherProps {
  currentAccountId: string | null;
  /** The user picked "All accounts" on purpose; see `ALL_ACCOUNTS_PARAM`. */
  isExplicitAll: boolean;
  className?: string;
}

/**
 * The account button of the FilterBar. Creating and editing accounts lives in
 * Settings · Accounts (`AccountsManager`).
 */
export default function AccountSwitcher({
  currentAccountId,
  isExplicitAll,
  className,
}: AccountSwitcherProps) {
  const { accounts, isLoading, error } = useAccounts();
  const active = resolveAccountSelection(accounts, { accountId: currentAccountId, isExplicitAll });

  // Pin a fallback (first visit, or a remembered account that is gone) into
  // the URL, so the page filters by the account the button shows.
  const activeId = active?.id ?? null;
  useEffect(() => {
    if (isLoading || error) return;
    if (activeId !== currentAccountId) setAccountFilter(activeId, isExplicitAll);
  }, [isLoading, error, activeId, currentAccountId, isExplicitAll]);

  if (!isLoading && accounts.length === 0) return null;

  return (
    <Select
      value={activeId ?? ALL_ACCOUNTS_VALUE}
      disabled={isLoading || Boolean(error)}
      onValueChange={(value) =>
        setAccountFilter(value === ALL_ACCOUNTS_VALUE ? null : value, value === ALL_ACCOUNTS_VALUE)
      }
    >
      {/* A combobox takes no name from its content, hence the label. */}
      <SelectTrigger
        aria-label={`Account: ${active?.name ?? "All accounts"}`}
        className={cn("min-w-0 font-medium", className)}
      >
        <Wallet />
        <SelectValue placeholder={error ? "Accounts unavailable" : "All accounts"} />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={ALL_ACCOUNTS_VALUE}>All accounts</SelectItem>
        {accounts.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            {account.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
