import { Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { IconTile } from "@/components/react/shared/IconTile";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { ResponsiveDialog } from "@/components/react/shared/ResponsiveDialog";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAccounts } from "@/hooks/useAccounts";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { Account } from "@/shared/types";

/** null: closed. An account: editing it. "new": creating one. */
type Editing = Account | "new" | null;

/** Settings · Accounts: create, rename and delete the tracker's accounts. */
export default function AccountsManager() {
  const { accounts, isLoading, error, refetch } = useAccounts();
  const { confirm, dialogProps } = useConfirm();
  const [editing, setEditing] = useState<Editing>(null);
  const [name, setName] = useState("");
  const [iban, setIban] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const open = (target: Exclude<Editing, null>) => {
    setEditing(target);
    setName(target === "new" ? "" : target.name);
    setIban(target === "new" ? "" : (target.iban ?? ""));
    setSaveError(null);
  };

  const save = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || !name.trim()) return;
    const body = { name: name.trim(), iban: iban.trim() || null };
    try {
      setIsSaving(true);
      if (editing === "new") await api.post("/api/accounts", body);
      else await api.patch(`/api/accounts/${editing.id}`, body);
      emit("accounts-changed");
      toast.success(editing === "new" ? "Account created" : "Account saved");
      setEditing(null);
    } catch (err) {
      setSaveError(errorMessage(err, "Could not save the account"));
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async (account: Account) => {
    const ok = await confirm({
      title: `Delete ${account.name}?`,
      description: "Only an account without transactions can be deleted.",
      confirmLabel: "Delete account",
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/accounts/${account.id}`);
      emit("accounts-changed");
      toast.success("Account deleted");
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete the account"));
    }
  };

  return (
    <>
      <SectionCard
        flush
        title="Accounts"
        description="Bank accounts in this tracker. The IBAN is used to match statement imports."
        action={
          <Button size="sm" onClick={() => open("new")}>
            <Plus />
            New account
          </Button>
        }
      >
        {isLoading ? (
          <LoadingSkeleton count={2} label="Loading accounts" />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} className="m-4" />
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="No accounts yet"
            description="Add one to book transactions into it."
          />
        ) : (
          <ul>
            {accounts.map((account) => (
              <li
                key={account.id}
                className="flex min-h-16 items-center gap-3 border-t px-5 py-2 text-sm first:border-t-0"
              >
                <IconTile icon={Wallet} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{account.name}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {account.iban ?? "No IBAN"}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${account.name}`}
                  onClick={() => open(account)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${account.name}`}
                  disabled={accounts.length <= 1}
                  onClick={() => remove(account)}
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(isOpen) => !isOpen && setEditing(null)}
        title={editing === "new" ? "New account" : "Edit account"}
        description="Track a bank account's transactions separately."
      >
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field id="account-name" label="Name">
            <Input
              id="account-name"
              placeholder="e.g. N26 Main"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSaving}
              maxLength={100}
            />
          </Field>
          <Field
            id="account-iban"
            label="IBAN (optional)"
            hint="Used to match bank statement imports."
          >
            <Input
              id="account-iban"
              aria-describedby="account-iban-hint"
              className="font-mono"
              placeholder="DE00 0000 0000 0000 0000 00"
              value={iban}
              onChange={(e) => setIban(e.target.value)}
              disabled={isSaving}
            />
          </Field>
          {saveError && <ErrorState title="Not saved" message={saveError} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving || !name.trim()}>
              {editing === "new" ? "Create account" : "Save changes"}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>

      <ConfirmDialog {...dialogProps} />
    </>
  );
}
