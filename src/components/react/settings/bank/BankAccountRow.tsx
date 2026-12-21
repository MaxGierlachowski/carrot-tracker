import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { api, errorMessage } from "@/lib/api-client";
import { bankNote } from "@/lib/bankNotes";
import { summarizeSync, type SyncOutcome } from "@/lib/bankSync";
import { emit } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import { relativeDay } from "@/lib/relativeDay";
import type { Account, BankAccount } from "@/shared/types";

/** Select values; Radix Select cannot hold an empty string. */
const none = "none";
const newAccount = "new";

function groupIban(iban: string): string {
  return iban
    .replace(/\s+/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function StatusBadge({ account }: { account: BankAccount }) {
  if (account.lastError) return <Badge variant="expense">{t("Error")}</Badge>;
  if (!account.accountId) return <Badge variant="outline">{t("Skipped")}</Badge>;
  if (!account.syncEnabled) return <Badge variant="neutral">{t("Paused")}</Badge>;
  if (!account.lastSynced) return <Badge variant="neutral">{t("Not synced yet")}</Badge>;
  return (
    <Badge variant="income">{t("Synced {date}", { date: relativeDay(account.lastSynced) })}</Badge>
  );
}

interface BankAccountRowProps {
  account: BankAccount;
  accounts: Account[];
  isOwner: boolean;
  onSaved: () => Promise<void>;
}

/** One bank account: which tracker account it books into, and from which date. */
export function BankAccountRow({ account, accounts, isOwner, onSaved }: BankAccountRowProps) {
  const [isSaving, setIsSaving] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState(account.name);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(account.name);
  const id = account.id;

  const patch = async (body: Record<string, unknown>) => {
    setIsSaving(true);
    try {
      const res = await api.patch<{ sync: SyncOutcome | null }>(`/api/bank/accounts/${id}`, body);
      toast.success(res?.sync ? summarizeSync(res.sync) : t("Saved"));
      if (body.createAccountName) emit("accounts-changed");
      await onSaved();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const chooseTarget = (value: string) => {
    if (value === newAccount) return setIsCreating(true);
    setIsCreating(false);
    void patch({ accountId: value === none ? null : value });
  };

  const rename = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = draftName.trim();
    // The bank's own label, or nothing, goes back to following the bank.
    const ok = await patch({ customName: next && next !== account.bankName ? next : null });
    if (ok) setIsRenaming(false);
  };

  const facts = [
    account.iban ? groupIban(account.iban) : (account.details ?? t("No IBAN")),
    account.balance !== null
      ? t("balance {amount}", { amount: formatCurrency(account.balance) })
      : null,
  ].filter(Boolean);
  const target = accounts.find((a) => a.id === account.accountId);

  return (
    <li className="grid gap-3 border-t px-5 py-3.5 text-sm lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_150px_120px] lg:items-end">
      <div className="min-w-0 self-center">
        {isRenaming ? (
          <form onSubmit={rename} className="flex items-center gap-1">
            <Input
              aria-label={t("Account name")}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setIsRenaming(false)}
              placeholder={account.bankName}
              maxLength={100}
              autoFocus
            />
            <Button type="submit" size="sm" disabled={isSaving}>
              {t("Save")}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setIsRenaming(false)}>
              {t("Cancel")}
            </Button>
          </form>
        ) : (
          <p className="flex min-w-0 items-baseline gap-2">
            <span className="truncate font-medium">{account.name}</span>
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setDraftName(account.name);
                  setIsRenaming(true);
                }}
                className="shrink-0 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                aria-label={t("Rename {name}", { name: account.name })}
              >
                {t("Rename")}
              </button>
            )}
          </p>
        )}
        <p className="font-mono text-xs break-words text-muted-foreground">{facts.join(" · ")}</p>
        {account.lastError && (
          <p role="alert" className="mt-1 text-xs font-medium text-destructive">
            {bankNote(account.lastError)}
          </p>
        )}
      </div>

      {isOwner ? (
        <>
          <Field id={`target-${id}`} label={t("Book into")}>
            <Select
              value={isCreating ? newAccount : (account.accountId ?? none)}
              onValueChange={chooseTarget}
              disabled={isSaving}
            >
              <SelectTrigger id={`target-${id}`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={none}>{t("Don’t import")}</SelectItem>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
                <SelectItem value={newAccount}>{t("New account…")}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field id={`from-${id}`} label={t("Import from")}>
            <Input
              id={`from-${id}`}
              type="date"
              defaultValue={account.syncFrom ?? ""}
              disabled={isSaving}
              onBlur={(e) => {
                const value = e.target.value || null;
                if (value !== (account.syncFrom ?? null)) void patch({ syncFrom: value });
              }}
            />
          </Field>
        </>
      ) : (
        <p className="text-muted-foreground lg:col-span-2 lg:self-center">
          {target ? t("Books into {name}", { name: target.name }) : t("Not imported")}
        </p>
      )}

      <div className="flex items-center gap-3 lg:flex-col lg:items-end lg:gap-2 lg:self-center">
        <StatusBadge account={account} />
        {isOwner && account.accountId && (
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span id={`auto-${id}`}>{t("Auto-sync")}</span>
            <Switch
              aria-labelledby={`auto-${id}`}
              checked={account.syncEnabled}
              disabled={isSaving}
              onCheckedChange={(checked) => void patch({ syncEnabled: checked })}
            />
          </span>
        )}
      </div>

      {isCreating && (
        <form
          className="flex flex-col gap-2 sm:flex-row sm:items-end lg:col-span-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await patch({ createAccountName: newName.trim() })) setIsCreating(false);
          }}
        >
          <Field id={`new-${id}`} label={t("New account name")} className="flex-1">
            <Input
              id={`new-${id}`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={255}
            />
          </Field>
          <Button type="submit" disabled={isSaving || !newName.trim()}>
            {t("Create and import")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setIsCreating(false)}>
            {t("Cancel")}
          </Button>
        </form>
      )}
    </li>
  );
}
