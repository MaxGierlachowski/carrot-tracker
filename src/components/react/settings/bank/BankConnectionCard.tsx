import { AlertTriangle, Check, MoreHorizontal, RefreshCw } from "lucide-react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { daysUntil, renewSoonDays } from "@/lib/bankSync";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Account, BankConnection } from "@/shared/types";

import { BankAccountRow } from "./BankAccountRow";

interface BankConnectionCardProps {
  connection: BankConnection;
  accounts: Account[];
  isOwner: boolean;
  isSyncing: boolean;
  isConnecting: boolean;
  onSync: () => void;
  onRenew: () => void;
  onDisconnect: () => void;
  onSaved: () => Promise<void>;
}

function consentLine(c: BankConnection, daysLeft: number | null): string {
  const sync = c.lastSynced ? `last sync ${formatDateTime(c.lastSynced)}` : "not synced yet";
  if (c.status === "expired") return "Consent expired, renew it to keep syncing";
  if (c.status === "pending") return "Waiting for the bank to confirm";
  if (daysLeft !== null && daysLeft >= 0 && daysLeft <= renewSoonDays) {
    return `Consent expires in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}, renew to keep syncing`;
  }
  return c.validUntil ? `Consent valid until ${formatDate(c.validUntil)} · ${sync}` : sync;
}

/** One bank login: its consent, actions, and every account it shares. */
export function BankConnectionCard({
  connection: c,
  accounts,
  isOwner,
  isSyncing,
  isConnecting,
  onSync,
  onRenew,
  onDisconnect,
  onSaved,
}: BankConnectionCardProps) {
  const daysLeft = daysUntil(c.validUntil);
  const isActive = c.status === "active";
  const isRenewSoon = isActive && daysLeft !== null && daysLeft <= renewSoonDays;
  const needsRenewal =
    isRenewSoon || c.status === "expired" || c.status === "revoked" || c.status === "error";

  const badge = isRenewSoon ? (
    <Badge variant="warning">
      <AlertTriangle aria-hidden="true" />
      Renew soon
    </Badge>
  ) : isActive ? (
    <Badge variant="income">
      <Check aria-hidden="true" />
      Connected
    </Badge>
  ) : c.status === "pending" ? (
    <Badge variant="outline">Pending</Badge>
  ) : (
    <Badge variant="expense">{c.status === "error" ? "Error" : "Expired"}</Badge>
  );

  return (
    <SectionCard
      flush
      wrapHeader
      title={c.bankName}
      description={consentLine(c, daysLeft)}
      contentClassName="[&>ul>li:first-child]:border-t-0"
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {badge}
          {isActive && !isRenewSoon && (
            <Button variant="outline" size="sm" onClick={onSync} disabled={isSyncing}>
              <RefreshCw aria-hidden="true" className={cn(isSyncing && "animate-spin")} />
              {isSyncing ? "Syncing…" : "Sync now"}
            </Button>
          )}
          {isOwner && needsRenewal && (
            <Button size="sm" onClick={onRenew} disabled={isConnecting}>
              Renew consent
            </Button>
          )}
          {(isOwner || isRenewSoon) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`More for ${c.bankName}`}>
                  <MoreHorizontal strokeWidth={2.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {isActive && (
                  <DropdownMenuItem onSelect={onSync} disabled={isSyncing}>
                    Sync now
                  </DropdownMenuItem>
                )}
                {isOwner && (
                  <DropdownMenuItem variant="destructive" onSelect={onDisconnect}>
                    Disconnect
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      }
    >
      {c.lastError && (
        <p role="alert" className="px-5 py-3 text-sm font-medium text-destructive">
          {c.lastError}
        </p>
      )}
      {c.accounts.length ? (
        <ul>
          {c.accounts.map((a) => (
            <BankAccountRow
              key={a.id}
              account={a}
              accounts={accounts}
              isOwner={isOwner}
              onSaved={onSaved}
            />
          ))}
        </ul>
      ) : (
        <p className="px-5 py-4 text-sm text-muted-foreground">The bank shared no accounts.</p>
      )}
    </SectionCard>
  );
}
