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

interface Account {
  id: number;
  name: string;
  iban: string | null;
  tracker_id: number;
}

interface AccountSwitcherProps {
  currentAccountId?: number | null;
  onAccountChange?: (accountId: number | null) => void;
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

  const fetchAccounts = useCallback(
    async (signal?: AbortSignal) => {
      try {
        setIsLoading(true);
        setError(null);

        const response = await fetch("/api/accounts", { signal });

        if (!response.ok) {
          throw new Error("Failed to fetch accounts");
        }

        const data = await response.json();
        setAccounts(data.accounts || []);

        // Set current account from prop or fallback to first account
        const activeAccount =
          data.accounts?.find((a: Account) => a.id === currentAccountId) ||
          data.accounts?.[0] ||
          null;

        setCurrentAccount(activeAccount);

        // Notify parent if account changed
        if (activeAccount?.id !== currentAccountId) {
          if (onAccountChange) {
            onAccountChange(activeAccount?.id ?? null);
          } else {
            const url = new URL(window.location.href);
            if (activeAccount?.id != null) {
              url.searchParams.set("account_id", String(activeAccount.id));
            } else {
              url.searchParams.delete("account_id");
            }
            window.history.replaceState({}, "", url);
            window.dispatchEvent(
              new CustomEvent("filters-changed", {
                detail: { accountId: activeAccount?.id ?? null },
              }),
            );
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load accounts");
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [currentAccountId, onAccountChange],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchAccounts(controller.signal);
    return () => controller.abort();
  }, [fetchAccounts]);

  const handleAccountChange = (value: string) => {
    const accountId = value === "all" ? null : parseInt(value, 10);
    const account = accounts.find((a) => a.id === accountId) || null;
    setCurrentAccount(account);

    if (onAccountChange) {
      onAccountChange(accountId);
    } else {
      // Update URL params directly when used in header context
      const url = new URL(window.location.href);
      if (accountId !== null) {
        url.searchParams.set("account_id", String(accountId));
      } else {
        url.searchParams.delete("account_id");
      }
      window.history.replaceState({}, "", url);
      // Dispatch event to notify content components
      window.dispatchEvent(
        new CustomEvent("filters-changed", {
          detail: { accountId },
        }),
      );
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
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

      const newAccount = await response.json();

      // Refresh accounts list
      await fetchAccounts();

      // Select the new account
      setCurrentAccount(newAccount);
      if (onAccountChange) {
        onAccountChange(newAccount.id);
      } else {
        const url = new URL(window.location.href);
        url.searchParams.set("account_id", String(newAccount.id));
        window.history.replaceState({}, "", url);
        window.dispatchEvent(
          new CustomEvent("filters-changed", {
            detail: { accountId: newAccount.id },
          }),
        );
      }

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

  const handleEditAccount = async (e: React.FormEvent) => {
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

      const updatedAccount = await response.json();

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

      // Refresh accounts list
      await fetchAccounts();

      // If the deleted account was selected, switch to all accounts
      if (currentAccount?.id === deletingAccount.id) {
        setCurrentAccount(null);
        if (onAccountChange) {
          onAccountChange(null);
        } else {
          const url = new URL(window.location.href);
          url.searchParams.delete("account_id");
          window.history.replaceState({}, "", url);
          window.dispatchEvent(
            new CustomEvent("filters-changed", {
              detail: { accountId: null },
            }),
          );
        }
      }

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
        <span className="text-muted-foreground text-sm">Loading accounts...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-destructive flex items-center gap-2 py-2">
        <Building2 className="h-4 w-4" />
        <span className="text-sm">Error loading accounts</span>
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="flex items-center justify-between py-2">
        <span className="text-muted-foreground text-sm">No accounts</span>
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
                  <p className="text-muted-foreground text-xs">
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
      <Select value={currentAccount?.id?.toString() ?? "all"} onValueChange={handleAccountChange}>
        <SelectTrigger className="bg-muted/50 h-9 w-[200px]">
          <SelectValue placeholder="Select account" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">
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
                <p className="text-muted-foreground text-xs">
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
                <p className="text-muted-foreground text-xs">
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
            <DialogTitle className="text-destructive flex items-center gap-2">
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
