"use client";

import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Plus, 
  CreditCard, 
  Loader2,
  Building2
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
  onAccountChange 
}: AccountSwitcherProps) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [currentAccount, setCurrentAccount] = useState<Account | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newAccountName, setNewAccountName] = useState("");
  const [newAccountIban, setNewAccountIban] = useState("");

  const fetchAccounts = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const response = await fetch("/api/accounts");
      
      if (!response.ok) {
        throw new Error("Failed to fetch accounts");
      }
      
      const data = await response.json();
      setAccounts(data.accounts || []);
      
      // Set current account from prop or fallback to first account
      const activeAccount = data.accounts?.find(
        (a: Account) => a.id === currentAccountId
      ) || data.accounts?.[0] || null;
      
      setCurrentAccount(activeAccount);
      
      // Notify parent if account changed
      if (activeAccount?.id !== currentAccountId) {
        onAccountChange?.(activeAccount?.id ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setIsLoading(false);
    }
  }, [currentAccountId, onAccountChange]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const handleAccountChange = (value: string) => {
    const accountId = value === "all" ? null : parseInt(value, 10);
    const account = accounts.find(a => a.id === accountId) || null;
    setCurrentAccount(account);
    onAccountChange?.(accountId);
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
        throw new Error("Failed to create account");
      }

      const newAccount = await response.json();
      
      // Refresh accounts list
      await fetchAccounts();
      
      // Select the new account
      setCurrentAccount(newAccount);
      onAccountChange?.(newAccount.id);
      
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
                  {isCreating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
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
      <Tabs 
        value={currentAccount?.id?.toString() ?? "all"} 
        onValueChange={handleAccountChange}
        className="w-full"
      >
        <TabsList className="h-9 bg-muted/50">
          <TabsTrigger value="all" className="gap-1.5 text-xs">
            <Building2 className="h-3.5 w-3.5" />
            All Accounts
          </TabsTrigger>
          {accounts.map((account) => (
            <TabsTrigger 
              key={account.id} 
              value={account.id.toString()}
              className="gap-1.5 text-xs"
            >
              <CreditCard className="h-3.5 w-3.5" />
              <span className="max-w-[100px] truncate hidden sm:inline">
                {account.name}
              </span>
              <span className="sm:hidden">
                {account.name.slice(0, 8)}{account.name.length > 8 ? "..." : ""}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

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
                {isCreating && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                Create Account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
