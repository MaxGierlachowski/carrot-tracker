import {
  AlertCircle,
  Check,
  Landmark,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage, withQuery } from "@/lib/api-client";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  Account,
  BankAccount,
  BankConnection,
  BankConnectionStatus,
  BankOption,
  BankSyncResult,
} from "@/shared/types";

interface BankConnectionsPanelProps {
  isOwner: boolean;
}

interface ConnectionsResponse {
  configured: boolean;
  data: BankConnection[];
}

interface SyncOutcome {
  status: "ok" | "skipped" | "expired" | "error";
  message?: string;
  accounts: BankSyncResult[];
}

const COUNTRIES = [
  { code: "AT", label: "Austria" },
  { code: "DE", label: "Germany" },
  { code: "CH", label: "Switzerland" },
  { code: "IT", label: "Italy" },
  { code: "NL", label: "Netherlands" },
  { code: "FR", label: "France" },
  { code: "ES", label: "Spain" },
];

const STATUS_STYLE: Record<BankConnectionStatus, string> = {
  active: "border-green-600/40 text-green-700 dark:text-green-400",
  pending: "text-muted-foreground",
  expired: "border-amber-500/50 text-amber-700 dark:text-amber-400",
  revoked: "text-muted-foreground",
  error: "border-destructive/50 text-destructive",
};

/** Value of the "import into" select that means "create a new account". */
const NEW_ACCOUNT = "__new__";

function summarizeSync(outcome: SyncOutcome): string {
  if (outcome.status !== "ok") return outcome.message ?? `Sync ${outcome.status}`;
  const created = outcome.accounts.reduce((n, a) => n + a.created, 0);
  const matched = outcome.accounts.reduce((n, a) => n + a.matched, 0);
  const failed = outcome.accounts.filter((a) => a.error).length;
  const parts = [`${created} new`, `${matched} matched to existing`];
  if (failed) parts.push(`${failed} account(s) failed`);
  const limited = outcome.accounts
    .filter((a) => a.limitedFrom)
    .map((a) => `${a.name}: the bank only goes back to ${formatDate(a.limitedFrom!)}`);
  return [`Synced: ${parts.join(", ")}`, ...limited].join(". ");
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  return Math.floor((Date.parse(iso) - Date.now()) / 86_400_000);
}

function BankAccountRow({
  account,
  accounts,
  isOwner,
  onSaved,
}: {
  account: BankAccount;
  accounts: Account[];
  isOwner: boolean;
  onSaved: () => Promise<void>;
}) {
  const [target, setTarget] = useState<string>(account.accountId ?? "");
  const [newName, setNewName] = useState(account.name);
  const [syncFrom, setSyncFrom] = useState(account.syncFrom ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(account.name);

  useEffect(() => {
    if (!isRenaming) setDraftName(account.name);
  }, [account.name, isRenaming]);

  const rename = async () => {
    const next = draftName.trim();
    setIsSaving(true);
    try {
      // Saving the bank's own label, or nothing, goes back to following the bank.
      await api.patch(`/api/bank/accounts/${account.id}`, {
        customName: next && next !== account.bankName ? next : null,
      });
      setIsRenaming(false);
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  const facts = [
    account.iban ?? "No IBAN",
    account.details,
    account.currency,
    account.lastSynced ? `synced ${formatDateTime(account.lastSynced)}` : null,
  ].filter(Boolean);

  const isDirty = target !== (account.accountId ?? "") || syncFrom !== (account.syncFrom ?? "");

  const save = async (syncEnabled?: boolean) => {
    setIsSaving(true);
    try {
      const body =
        target === NEW_ACCOUNT
          ? { createAccountName: newName, syncFrom: syncFrom || null, syncEnabled }
          : { accountId: target || null, syncFrom: syncFrom || null, syncEnabled };
      const res = await api.patch<{ account: BankAccount; sync: SyncOutcome | null }>(
        `/api/bank/accounts/${account.id}`,
        body,
      );
      toast.success(res.sync ? summarizeSync(res.sync) : "Saved");
      await onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <li className="space-y-3 px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          {isRenaming ? (
            <form
              className="flex items-center gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                void rename();
              }}
            >
              <Input
                aria-label="Account name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setIsRenaming(false);
                }}
                maxLength={100}
                placeholder={account.bankName}
                className="h-8 max-w-xs"
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
              />
              <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                disabled={isSaving}
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span className="sr-only">Save name</span>
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => setIsRenaming(false)}
              >
                <X className="h-4 w-4" />
                <span className="sr-only">Cancel renaming</span>
              </Button>
            </form>
          ) : (
            <div className="flex min-w-0 items-center gap-1">
              <p className="truncate text-sm font-medium">{account.name}</p>
              {isOwner && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 shrink-0 text-muted-foreground"
                  onClick={() => setIsRenaming(true)}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="sr-only">Rename {account.name}</span>
                </Button>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {facts.join(" · ")}
            {account.customName ? ` · bank calls it “${account.bankName}”` : ""}
          </p>
        </div>
        {account.balance !== null && (
          <div className="text-right">
            <p className="text-sm font-semibold tabular-nums">{formatCurrency(account.balance)}</p>
            {account.balanceAt && (
              <p className="text-xs text-muted-foreground">{formatDate(account.balanceAt)}</p>
            )}
          </div>
        )}
        {account.accountId && (
          <div className="flex items-center gap-2">
            <Label htmlFor={`sync-${account.id}`} className="text-xs">
              Auto-sync
            </Label>
            <Switch
              id={`sync-${account.id}`}
              checked={account.syncEnabled}
              disabled={!isOwner || isSaving}
              onCheckedChange={(checked) => save(checked)}
            />
          </div>
        )}
      </div>

      {account.lastError && (
        <p className="flex items-start gap-1 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
          {account.lastError}
        </p>
      )}

      {isOwner && (
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <div className="space-y-1">
            <Label htmlFor={`target-${account.id}`} className="text-xs">
              Import into
            </Label>
            <select
              id={`target-${account.id}`}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
            >
              <option value="">Don’t import</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
              <option value={NEW_ACCOUNT}>+ New account…</option>
            </select>
            {target === NEW_ACCOUNT && (
              <Input
                aria-label="New account name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={255}
              />
            )}
          </div>
          <div className="space-y-1">
            <Label htmlFor={`from-${account.id}`} className="text-xs">
              Import from
            </Label>
            <Input
              id={`from-${account.id}`}
              type="date"
              value={syncFrom}
              onChange={(e) => setSyncFrom(e.target.value)}
              title="Bookings before this date are not imported, e.g. because a CSV already covers them. Empty: the last 30 days."
            />
          </div>
          <Button
            size="sm"
            onClick={() => save()}
            disabled={!isDirty || isSaving || (target === NEW_ACCOUNT && !newName.trim())}
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
          </Button>
        </div>
      )}
    </li>
  );
}

/**
 * Connect banks over PSD2 (through Enable Banking), map each bank account --
 * every N26 Space is one -- to a tracker account, and sync.
 */
export default function BankConnectionsPanel({ isOwner }: BankConnectionsPanelProps) {
  const [connections, setConnections] = useState<BankConnection[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isConfigured, setIsConfigured] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isPicking, setIsPicking] = useState(false);
  const [country, setCountry] = useState("AT");
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [isLoadingBanks, setIsLoadingBanks] = useState(false);
  const [query, setQuery] = useState("");
  const [connectingBank, setConnectingBank] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const { confirm, dialogProps } = useConfirm();

  const load = useCallback(async () => {
    try {
      const [res, accs] = await Promise.all([
        api.get<ConnectionsResponse>("/api/bank/connections"),
        api.get<Account[]>("/api/accounts"),
      ]);
      setConnections(res.data);
      setIsConfigured(res.configured);
      setAccounts(accs);
      setLoadError(null);
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!isPicking) return;
    let isCancelled = false;
    setIsLoadingBanks(true);
    api
      .get<BankOption[]>(withQuery("/api/bank/banks", { country }))
      .then((list) => !isCancelled && setBanks(list))
      .catch((err) => !isCancelled && toast.error(errorMessage(err)))
      .finally(() => !isCancelled && setIsLoadingBanks(false));
    return () => {
      isCancelled = true;
    };
  }, [isPicking, country]);

  const filteredBanks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (q ? banks.filter((b) => b.name.toLowerCase().includes(q)) : banks).slice(0, 60);
  }, [banks, query]);

  const connect = async (bank: { name: string; country: string }) => {
    setConnectingBank(bank.name);
    try {
      const { url } = await api.post<{ url: string }>("/api/bank/connections", {
        bankName: bank.name,
        country: bank.country,
      });
      window.location.href = url;
    } catch (err) {
      toast.error(errorMessage(err));
      setConnectingBank(null);
    }
  };

  const syncNow = async (connection: BankConnection) => {
    setSyncingId(connection.id);
    try {
      const outcome = await api.post<SyncOutcome>(`/api/bank/connections/${connection.id}/sync`);
      (outcome.status === "ok" ? toast.success : toast.warning)(summarizeSync(outcome));
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSyncingId(null);
    }
  };

  const disconnect = async (connection: BankConnection) => {
    const ok = await confirm({
      title: `Disconnect ${connection.bankName}?`,
      description:
        "The bank consent is ended and syncing stops. Transactions already imported stay in the tracker.",
      confirmLabel: "Disconnect",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/bank/connections/${connection.id}`);
      toast.success("Bank disconnected");
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Landmark className="h-5 w-5" />
          Bank sync
        </CardTitle>
        <CardDescription>
          Connect your bank once and bookings arrive automatically, about four times a day. Payments
          that match a subscription or an existing entry are reconciled instead of added twice.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : loadError ? (
          <p className="text-sm text-destructive">{loadError}</p>
        ) : !isConfigured ? (
          <p className="text-sm text-muted-foreground">
            Bank sync is not set up on this server yet. Set <code>ENABLE_BANKING_APP_ID</code> and{" "}
            <code>ENABLE_BANKING_PRIVATE_KEY</code> (see docs/BANK_SYNC.md).
          </p>
        ) : (
          <>
            {connections.length === 0 && !isPicking && (
              <p className="text-sm text-muted-foreground">No bank connected yet.</p>
            )}

            {connections.map((c) => {
              const days = daysUntil(c.validUntil);
              return (
                <section
                  key={c.id}
                  aria-label={`${c.bankName} connection`}
                  className="rounded-lg border"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{c.bankName}</span>
                        <Badge variant="outline" className={cn("text-xs", STATUS_STYLE[c.status])}>
                          {c.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {c.lastSynced
                          ? `Last sync ${formatDateTime(c.lastSynced)}`
                          : "Not synced yet"}
                        {c.validUntil &&
                          ` · consent until ${formatDate(c.validUntil)}${
                            days !== null && days <= 14 && days >= 0 ? ` (${days} days left)` : ""
                          }`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {c.status === "active" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1"
                          onClick={() => syncNow(c)}
                          disabled={syncingId === c.id}
                        >
                          <RefreshCw
                            className={cn("h-4 w-4", syncingId === c.id && "animate-spin")}
                          />
                          Sync now
                        </Button>
                      )}
                      {isOwner && c.status !== "active" && c.status !== "pending" && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-1"
                          onClick={() => connect({ name: c.bankName, country: c.country })}
                          disabled={connectingBank !== null}
                        >
                          <Link2 className="h-4 w-4" />
                          Reconnect
                        </Button>
                      )}
                      {isOwner && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => disconnect(c)}
                          aria-label={`Disconnect ${c.bankName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  {c.lastError && (
                    <p className="flex items-start gap-1 px-3 pt-2 text-xs text-destructive">
                      <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
                      {c.lastError}
                    </p>
                  )}
                  {c.accounts.length ? (
                    <ul className="divide-y divide-border">
                      {c.accounts.map((a) => (
                        <BankAccountRow
                          key={a.id}
                          account={a}
                          accounts={accounts}
                          isOwner={isOwner}
                          onSaved={load}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p className="px-3 py-2 text-xs text-muted-foreground">
                      The bank shared no accounts.
                    </p>
                  )}
                </section>
              );
            })}

            {isOwner &&
              (isPicking ? (
                <section aria-label="Choose a bank" className="space-y-3 rounded-lg border p-3">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      aria-label="Country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="h-9 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <div className="relative flex-1">
                      <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        aria-label="Search banks"
                        placeholder="Search, e.g. N26, Erste"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="pl-8"
                      />
                    </div>
                    <Button variant="ghost" onClick={() => setIsPicking(false)}>
                      Cancel
                    </Button>
                  </div>
                  {isLoadingBanks ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading banks…
                    </div>
                  ) : (
                    <ul className="max-h-72 space-y-1 overflow-y-auto">
                      {filteredBanks.map((b) => (
                        <li key={`${b.country}-${b.name}`}>
                          <button
                            type="button"
                            onClick={() => connect(b)}
                            disabled={connectingBank !== null}
                            className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                          >
                            {b.logo ? (
                              <img src={b.logo} alt="" className="h-6 w-6 rounded object-contain" />
                            ) : (
                              <Landmark className="h-6 w-6 text-muted-foreground" />
                            )}
                            <span className="flex-1">{b.name}</span>
                            {b.beta && (
                              <Badge variant="outline" className="text-xs">
                                beta
                              </Badge>
                            )}
                            {connectingBank === b.name && (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                          </button>
                        </li>
                      ))}
                      {!filteredBanks.length && (
                        <li className="px-2 text-sm text-muted-foreground">No bank found.</li>
                      )}
                    </ul>
                  )}
                  <p className="text-xs text-muted-foreground">
                    You will log in at your bank and approve read access. Carrot Tracker never sees
                    your banking password.
                  </p>
                </section>
              ) : (
                <Button onClick={() => setIsPicking(true)} className="gap-2">
                  <Plus className="h-4 w-4" />
                  Connect a bank
                </Button>
              ))}
          </>
        )}
      </CardContent>
      <ConfirmDialog {...dialogProps} />
    </Card>
  );
}
