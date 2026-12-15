import {
  AlertTriangle,
  Building2,
  CreditCard,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api-client";
import { emit } from "@/lib/events";
import type { Account } from "@/shared/types";

interface AccountSwitcherProps {
  currentAccountId?: string | null;
  onAccountChange?: (accountId: string | null) => void;
}

/**
 * Records that the user deliberately chose "All Accounts".
 *
 * A missing `account_id` used to mean two different things -- "show everything"
 * and "nothing picked yet" -- so the switcher force-selected the first account
 * on every load and the choice silently snapped back. This flag separates them.
 *
 * It is a parameter of its own rather than `account_id=all` because every
 * dashboard page reads `account_id` and forwards it to the API as a filter: a
 * sentinel there would be queried as a real account id. Absent `account_id`
 * still means "all accounts" to every other reader.
 */
export const ALL_ACCOUNTS_PARAM = "account_scope";
const ALL_ACCOUNTS_VALUE = "all";

/** What the URL says about which account is filtered. */
export interface AccountSelection {
  accountId: string | null;
  isExplicitAll: boolean;
}

/**
 * Which account the switcher should show.
 *
 * The first account is a fallback for a visitor who has not chosen yet (or
 * whose remembered account no longer exists) -- never an override of a
 * deliberate "All Accounts".
 */
export function resolveAccountSelection(
  accounts: Account[],
  selection: AccountSelection,
): Account | null {
  const matched = selection.accountId
    ? (accounts.find((a) => a.id === selection.accountId) ?? null)
    : null;
  return matched ?? (selection.isExplicitAll ? null : (accounts[0] ?? null));
}

export default function AccountSwitcher({
  currentAccountId,
  onAccountChange,
}: AccountSwitcherProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentAccount, setCurrentAccount] = useState<Account | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create dialog state
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountIban, setNewAccountIban] = useState("");

  // Edit dialog state
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [editName, setEditName] = useState("");
  const [editIban, setEditIban] = useState("");

  // Delete dialog state
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState<Account | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  /**
   * What the page currently says is selected.
   *
   * In header mode that is the URL, not the prop: the prop is whatever the page
   * was loaded with, so a refetch after a create or edit used to snap the
   * selection back to it.
   */
  const readSelection = useCallback((): AccountSelection => {
    if (onAccountChange || typeof window === "undefined") {
      return { accountId: currentAccountId ?? null, isExplicitAll: false };
    }
    const params = new URLSearchParams(window.location.search);
    return {
      accountId: params.get("account_id") || null,
      isExplicitAll: params.get(ALL_ACCOUNTS_PARAM) === ALL_ACCOUNTS_VALUE,
    };
  }, [currentAccountId, onAccountChange]);

  const applySelection = useCallback(
    (accountId: string | null, opts: { isExplicitAll: boolean }) => {
      if (onAccountChange) {
        onAccountChange(accountId);
        return;
      }

      // Update URL params directly when used in header context
      const url = new URL(window.location.href);
      if (accountId !== null) {
        url.searchParams.set("account_id", accountId);
        url.searchParams.delete(ALL_ACCOUNTS_PARAM);
      } else {
        url.searchParams.delete("account_id");
        if (opts.isExplicitAll) {
          url.searchParams.set(ALL_ACCOUNTS_PARAM, ALL_ACCOUNTS_VALUE);
        } else {
          url.searchParams.delete(ALL_ACCOUNTS_PARAM);
        }
      }
      window.history.replaceState({}, "", url);
      // Dispatch event to notify content components
      emit("filters-changed", { accountId });
    },
    [onAccountChange],
  );

  const fetchAccounts = useCallback(
    // `isCancelled` rather than an `AbortController`: the API client takes no
    // signal, so the old controller aborted nothing -- it only suppressed the
    // `setIsLoading(false)`, which left the switcher stuck on its spinner with
    // no select to click.
    async (isCancelled: () => boolean = () => false) => {
      try {
        setIsLoading(true);
        setError(null);

        const list = (await api.get<Account[]>("/api/accounts")) ?? [];
        if (isCancelled()) return;
        setAccounts(list);

        const selection = readSelection();
        const activeAccount = resolveAccountSelection(list, selection);

        setCurrentAccount(activeAccount);

        // Pin the fallback into the URL so the rest of the page filters by the
        // same account the switcher is showing.
        if ((activeAccount?.id ?? null) !== selection.accountId) {
          applySelection(activeAccount?.id ?? null, { isExplicitAll: selection.isExplicitAll });
        }
      } catch (err) {
        if (isCancelled()) return;
        setError(err instanceof Error ? err.message : "Failed to load accounts");
      } finally {
        // Always clear it, even for a superseded request: a spinner that never
        // stops is worse than a momentary flicker.
        setIsLoading(false);
      }
    },
    [applySelection, readSelection],
  );

  useEffect(() => {
    let cancelled = false;
    fetchAccounts(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [fetchAccounts]);

  const handleAccountChange = (value: string) => {
    const isExplicitAll = value === ALL_ACCOUNTS_VALUE;
    const accountId = isExplicitAll ? null : value;
    setCurrentAccount(accounts.find((a) => a.id === accountId) || null);
    applySelection(accountId, { isExplicitAll });
  };

  const handleCreateAccount = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newAccountName.trim()) return;

    try {
      setIsCreating(true);

      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newAccountName.trim(),
          iban: newAccountIban.trim() || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to create account");
      }

      const { data: newAccount } = await response.json();

      // Refresh accounts list
      await fetchAccounts();

      // Select the new account
      setCurrentAccount(newAccount);
      applySelection(newAccount.id, { isExplicitAll: false });

      // Reset form and close dialog
      setNewAccountName("");
      setNewAccountIban("");
      setIsCreateDialogOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create account");
    } finally {
      setIsCreating(false);
    }
  };

  const openEditDialog = (account: Account) => {
    setEditingAccount(account);
    setEditName(account.name);
    setEditIban(account.iban || "");
    setIsEditDialogOpen(true);
  };

  const handleEditAccount = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingAccount || !editName.trim()) return;

    try {
      setIsEditing(true);

      const response = await fetch(`/api/accounts/${editingAccount.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          iban: editIban.trim() || null,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to update account");
      }

      const { data: updatedAccount } = await response.json();

      // Refresh accounts list
      await fetchAccounts();

      // Update current account if it was the edited one
      if (currentAccount?.id === updatedAccount.id) {
        setCurrentAccount(updatedAccount);
      }

      // Reset and close dialog
      setIsEditDialogOpen(false);
      setEditingAccount(null);
      setEditName("");
      setEditIban("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update account");
    } finally {
      setIsEditing(false);
    }
  };

  const openDeleteDialog = (account: Account) => {
    setDeletingAccount(account);
    setDeleteError(null);
    setIsDeleteDialogOpen(true);
  };

  const handleDeleteAccount = async () => {
    if (!deletingAccount) return;

    try {
      setIsDeleting(true);
      setDeleteError(null);

      const response = await fetch(`/api/accounts/${deletingAccount.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to delete account");
      }

      // If the deleted account was selected, switch to all accounts -- and
      // record that as a real choice so the next load does not pick one for us.
      // Done before the refetch, so the refetch reads the new selection.
      if (currentAccount?.id === deletingAccount.id) {
        setCurrentAccount(null);
        applySelection(null, { isExplicitAll: true });
      }

      // Refresh accounts list
      await fetchAccounts();

      // Reset and close dialog
      setIsDeleteDialogOpen(false);
      setDeletingAccount(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Failed to delete account");
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-sm text-muted-foreground">Loading accounts...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center gap-2 py-2 text-destructive">
        <Building2 className="h-4 w-4" />
        <span className="text-sm">Error loading accounts</span>
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="flex items-center justify-between py-2">
        <span className="text-sm text-muted-foreground">No accounts</span>
        <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="gap-1">
              <Plus className="h-3.5 w-3.5" />
              Add Account
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleCreateAccount}>
              <DialogHeader>
                <DialogTitle>Create Account</DialogTitle>
                <DialogDescription>
                  Add a new bank account to track transactions separately.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Account Name</Label>
                  <Input
                    id="name"
                    placeholder="e.g., Main Account, Shared Account"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    disabled={isCreating}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="iban">IBAN (optional)</Label>
                  <Input
                    id="iban"
                    placeholder="DE00 0000 0000 0000 0000 00"
                    value={newAccountIban}
                    onChange={(e) => setNewAccountIban(e.target.value)}
                    disabled={isCreating}
                  />
                  <p className="text-xs text-muted-foreground">
                    Used for automatic matching when uploading bank statements.
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreateDialogOpen(false)}
                  disabled={isCreating}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isCreating || !newAccountName.trim()}>
                  {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create Account
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Select value={currentAccount?.id ?? ALL_ACCOUNTS_VALUE} onValueChange={handleAccountChange}>
        <SelectTrigger className="h-9 w-[200px] bg-muted/50">
          <SelectValue placeholder="Select account" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_ACCOUNTS_VALUE}>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0" />
              <span>All Accounts</span>
            </div>
          </SelectItem>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id.toString()}>
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 shrink-0" />
                <span className="truncate">{account.name}</span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Manage Account Options */}
      {currentAccount && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              aria-label={`Account options for ${currentAccount.name}`}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openEditDialog(currentAccount)}>
              <Pencil className="mr-2 h-4 w-4" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => openDeleteDialog(currentAccount)}
              disabled={accounts.length <= 1}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {/* Create Account Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            aria-label="Add new account"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </DialogTrigger>
        <DialogContent>
          <form onSubmit={handleCreateAccount}>
            <DialogHeader>
              <DialogTitle>Create Account</DialogTitle>
              <DialogDescription>
                Add a new bank account to track transactions separately.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Account Name</Label>
                <Input
                  id="name"
                  placeholder="e.g., Main Account, Shared Account"
                  value={newAccountName}
                  onChange={(e) => setNewAccountName(e.target.value)}
                  disabled={isCreating}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="iban">IBAN (optional)</Label>
                <Input
                  id="iban"
                  placeholder="DE00 0000 0000 0000 0000 00"
                  value={newAccountIban}
                  onChange={(e) => setNewAccountIban(e.target.value)}
                  disabled={isCreating}
                />
                <p className="text-xs text-muted-foreground">
                  Used for automatic matching when uploading bank statements.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateDialogOpen(false)}
                disabled={isCreating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating || !newAccountName.trim()}>
                {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Account Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <form onSubmit={handleEditAccount}>
            <DialogHeader>
              <DialogTitle>Edit Account</DialogTitle>
              <DialogDescription>Update the account name and IBAN.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Account Name</Label>
                <Input
                  id="edit-name"
                  placeholder="e.g., Main Account"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  disabled={isEditing}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-iban">IBAN (optional)</Label>
                <Input
                  id="edit-iban"
                  placeholder="DE00 0000 0000 0000 0000 00"
                  value={editIban}
                  onChange={(e) => setEditIban(e.target.value)}
                  disabled={isEditing}
                />
                <p className="text-xs text-muted-foreground">
                  Used for automatic matching when uploading bank statements.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsEditDialogOpen(false)}
                disabled={isEditing}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isEditing || !editName.trim()}>
                {isEditing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Account Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Delete Account
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete "{deletingAccount?.name}"? This action cannot be
              undone. All transactions associated with this account will lose their account
              association.
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <Alert variant="destructive" className="mt-4">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{deleteError}</AlertDescription>
            </Alert>
          )}

          {accounts.length <= 1 && (
            <Alert variant="destructive" className="mt-4">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Cannot delete the last account. At least one account is required.
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              onClick={() => setIsDeleteDialogOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={isDeleting || accounts.length <= 1}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
