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
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface AccountSwitcherProps {
  currentAccountId: string | null;
  className?: string;
}

/**
 * The account button of the FilterBar. Creating and editing accounts lives in
 * Settings · Accounts (`AccountsManager`).
 */
export default function AccountSwitcher({ currentAccountId, className }: AccountSwitcherProps) {
  const { accounts, isLoading, error } = useAccounts();
  const active = resolveAccountSelection(accounts, currentAccountId);

  // A remembered account that is gone falls back to all accounts: clear it
  // from the URL, so the page filters the way the button reads.
  const activeId = active?.id ?? null;
  useEffect(() => {
    if (isLoading || error) return;
    if (activeId !== currentAccountId) setAccountFilter(activeId);
  }, [isLoading, error, activeId, currentAccountId]);

  if (!isLoading && accounts.length === 0) return null;

  return (
    <Select
      value={activeId ?? ALL_ACCOUNTS_VALUE}
      disabled={isLoading || Boolean(error)}
      onValueChange={(value) => setAccountFilter(value === ALL_ACCOUNTS_VALUE ? null : value)}
    >
      {/* A combobox takes no name from its content, hence the label. */}
      <SelectTrigger
        aria-label={t("Account: {name}", { name: active?.name ?? t("All accounts") })}
        className={cn("min-w-0 font-medium", className)}
      >
        <Wallet />
        <SelectValue placeholder={error ? t("Accounts unavailable") : t("All accounts")} />
      </SelectTrigger>
      <SelectContent align="end">
        <SelectItem value={ALL_ACCOUNTS_VALUE}>{t("All accounts")}</SelectItem>
        {accounts.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            {account.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
