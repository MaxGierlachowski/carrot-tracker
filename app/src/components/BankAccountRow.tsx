import { useQueryClient } from "@tanstack/react-query";
import { startOfYear } from "date-fns";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { summarizeSync, type SyncOutcome } from "@/lib/bankSync";
import { formatCurrency, toDateString } from "@/lib/format";
import { relativeDay } from "@/lib/relativeDay";
import type { BankAccount } from "@/shared/types";

import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { useAccounts } from "~/lib/queries";

import { ChipPicker } from "./ChipPicker";
import { DateField } from "./DateField";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Switch } from "./ui/switch";
import { Text } from "./ui/text";

const NONE = "none";
const NEW = "new";

function groupIban(iban: string) {
  return iban
    .replace(/\s+/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function status(account: BankAccount): { label: string; className: string } {
  if (account.lastError) return { label: "Error", className: "text-expense" };
  if (!account.accountId) return { label: "Skipped", className: "text-muted-foreground" };
  if (!account.syncEnabled) return { label: "Paused", className: "text-muted-foreground" };
  if (!account.lastSynced) return { label: "Not synced yet", className: "text-muted-foreground" };
  return { label: `Synced ${relativeDay(account.lastSynced)}`, className: "text-income" };
}

interface BankAccountRowProps {
  account: BankAccount;
  canEdit: boolean;
  onChanged: () => void;
}

/** One bank account: its name, which tracker account it books into, and from which date. */
export function BankAccountRow({ account, canEdit, onChanged }: BankAccountRowProps) {
  const { data: accounts = [] } = useAccounts();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState(account.name);
  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState(account.name);

  const patch = async (body: Record<string, unknown>) => {
    setIsSaving(true);
    try {
      const { sync } = await api.patch<{ sync: SyncOutcome | null }>(
        `/api/bank/accounts/${account.id}`,
        body,
      );
      notify(sync ? summarizeSync(sync) : "Saved");
      if (body.createAccountName) queryClient.invalidateQueries({ queryKey: ["accounts"] });
      onChanged();
      return true;
    } catch (err) {
      notifyError(err);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const rename = async () => {
    const next = draftName.trim();
    // The bank's own label, or nothing, goes back to following the bank.
    const ok = await patch({ customName: next && next !== account.bankName ? next : null });
    if (ok) setIsRenaming(false);
  };

  const choose = (value: string) => {
    if (value === NEW) return setIsCreating(true);
    setIsCreating(false);
    patch({ accountId: value === NONE ? null : value });
  };

  const create = async () => {
    if (await patch({ createAccountName: newName.trim() })) setIsCreating(false);
  };

  const facts = [
    account.iban ? groupIban(account.iban) : (account.details ?? "No IBAN"),
    account.balance !== null ? `balance ${formatCurrency(account.balance)}` : null,
  ].filter(Boolean);
  const badge = status(account);
  const target = accounts.find((a) => a.id === account.accountId);
  const options = [
    { value: NONE, label: "Don’t import" },
    ...accounts.map((a) => ({ value: a.id, label: a.name })),
    { value: NEW, label: "New account…" },
  ];

  return (
    <View className="gap-3 px-4 py-3" style={isSaving ? { opacity: 0.6 } : undefined}>
      {isRenaming ? (
        <View className="gap-2">
          <Input
            value={draftName}
            onChangeText={setDraftName}
            placeholder={account.bankName}
            accessibilityLabel="Account name"
            maxLength={100}
            autoFocus
          />
          <View className="flex-row gap-2">
            <Button size="sm" className="flex-1" onPress={rename} disabled={isSaving}>
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="flex-1"
              onPress={() => setIsRenaming(false)}
            >
              Cancel
            </Button>
          </View>
        </View>
      ) : (
        <View className="flex-row items-start gap-3">
          <View className="flex-1 gap-0.5">
            <Text className="text-base font-medium">{account.name}</Text>
            <Text variant="caption">{facts.join(" · ")}</Text>
            <Text className={`text-xs font-medium ${badge.className}`}>{badge.label}</Text>
            {account.lastError && (
              <Text className="text-xs text-destructive">{account.lastError}</Text>
            )}
          </View>
          {canEdit && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Rename ${account.name}`}
              onPress={() => {
                setDraftName(account.name);
                setIsRenaming(true);
              }}
              className="h-9 justify-center px-2"
            >
              <Text className="text-sm text-muted-foreground underline">Rename</Text>
            </Pressable>
          )}
        </View>
      )}

      {canEdit ? (
        <>
          <View className="gap-1.5">
            <Text variant="label">Book into</Text>
            <ChipPicker
              wrap
              label={`Account for ${account.name}`}
              value={isCreating ? NEW : (account.accountId ?? NONE)}
              options={options}
              onChange={choose}
            />
          </View>
          {isCreating && (
            <View className="gap-2 rounded-lg bg-muted p-3">
              <Text variant="label">New account name</Text>
              <Input
                value={newName}
                onChangeText={setNewName}
                accessibilityLabel="New account name"
                maxLength={255}
              />
              <View className="flex-row gap-2">
                <Button
                  size="sm"
                  className="flex-1"
                  onPress={create}
                  disabled={isSaving || !newName.trim()}
                >
                  Create and import
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  onPress={() => setIsCreating(false)}
                >
                  Cancel
                </Button>
              </View>
            </View>
          )}
          <View className="gap-1.5">
            <Text variant="label">Import from</Text>
            <ImportFrom
              value={account.syncFrom}
              onChange={(syncFrom) => void patch({ syncFrom })}
              name={account.name}
            />
          </View>
          {account.accountId && (
            <View className="flex-row items-center justify-between">
              <Text className="text-sm">Sync automatically</Text>
              <Switch
                accessibilityLabel={`Sync ${account.name} automatically`}
                value={account.syncEnabled}
                disabled={isSaving}
                onValueChange={(syncEnabled) => void patch({ syncEnabled })}
              />
            </View>
          )}
        </>
      ) : (
        <Text className="text-sm text-muted-foreground">
          {target ? `Books into ${target.name}` : "Not imported"}
        </Text>
      )}
    </View>
  );
}

interface ImportFromProps {
  value: string | null;
  onChange: (value: string | null) => void;
  name: string;
}

/** The first booking date to import; without one the bank decides how far back. */
function ImportFrom({ value, onChange, name }: ImportFromProps) {
  if (!value) {
    return (
      <Button
        variant="outline"
        size="sm"
        accessibilityLabel={`Import ${name} from a date`}
        onPress={() => onChange(toDateString(startOfYear(new Date())))}
      >
        Everything the bank offers · set a date
      </Button>
    );
  }
  return (
    <View className="flex-row items-center gap-2">
      <View className="flex-1">
        <DateField label={`Import ${name} from`} value={value} onChange={onChange} />
      </View>
      <Button variant="ghost" size="sm" onPress={() => onChange(null)}>
        Clear
      </Button>
    </View>
  );
}
