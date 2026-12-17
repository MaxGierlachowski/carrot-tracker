import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Landmark, Plus, RefreshCw } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import {
  bankCountries,
  daysUntil,
  renewSoonDays,
  summarizeSync,
  type SyncOutcome,
} from "@/lib/bankSync";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import type { BankAccount, BankConnection, BankOption } from "@/shared/types";

import { ChipPicker } from "~/components/ChipPicker";
import { IconTile } from "~/components/IconTile";
import { Divider, ListRow } from "~/components/ListRow";
import { Page } from "~/components/Page";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { connectBank, describeOutcome } from "~/lib/bankLink";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useAccounts, useCurrentTracker } from "~/lib/queries";
import { useDebounced } from "~/lib/useDebounced";

interface ConnectionsResponse {
  configured: boolean;
  data: BankConnection[];
}

const statusLabels: Record<BankConnection["status"], string> = {
  pending: "Waiting for the bank",
  active: "Connected",
  expired: "Consent expired",
  revoked: "Revoked",
  error: "Error",
};

/** Settings · Bank sync: connect banks, choose where each bank account books into, sync. */
export default function BankSync() {
  const { isOwner } = useCurrentTracker();
  const queryClient = useQueryClient();
  const [isPicking, setIsPicking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const connections = useQuery({
    queryKey: ["bank-connections"],
    queryFn: () => api.get<ConnectionsResponse>("/api/bank/connections"),
  });

  const run = async (key: string, task: () => Promise<void>) => {
    setBusy(key);
    try {
      await task();
    } catch (err) {
      notifyError(err);
    } finally {
      setBusy(null);
      connections.refetch();
    }
  };

  const connect = (bank: { name: string; country: string }) =>
    run(`connect-${bank.name}`, async () => {
      const outcome = await connectBank(bank);
      notify(describeOutcome(outcome));
      if (outcome === "connected") setIsPicking(false);
    });

  const sync = (c: BankConnection) =>
    run(`sync-${c.id}`, async () => {
      const outcome = await api.post<SyncOutcome>(`/api/bank/connections/${c.id}/sync`);
      notify(summarizeSync(outcome));
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
    });

  const disconnect = async (c: BankConnection) => {
    const ok = await confirm({
      title: `Disconnect ${c.bankName}?`,
      message:
        "The bank consent ends and syncing stops. Transactions already imported stay in the tracker.",
      confirmLabel: "Disconnect",
      isDestructive: true,
    });
    if (ok) await run(`remove-${c.id}`, () => api.delete(`/api/bank/connections/${c.id}`));
  };

  if (connections.isLoading) return <LoadingRows />;
  if (connections.error) {
    return <ErrorState error={connections.error} onRetry={() => connections.refetch()} />;
  }
  const { configured, data: list } = connections.data ?? { configured: false, data: [] };

  return (
    <Page onRefresh={() => connections.refetch()} isRefreshing={connections.isRefetching}>
      <View className="flex-row items-center gap-3 rounded-xl bg-muted px-4 py-3.5">
        <IconTile icon={Landmark} tone="brand" />
        <Text className="flex-1 text-sm">
          {configured
            ? "Booked transactions sync about every 6 hours through Enable Banking (PSD2)."
            : "Bank sync is not set up on this server yet."}
        </Text>
      </View>

      {isOwner && configured && !isPicking && (
        <Button icon={Plus} onPress={() => setIsPicking(true)}>
          Connect a bank
        </Button>
      )}
      {isPicking && (
        <BankPicker busy={busy} onConnect={connect} onCancel={() => setIsPicking(false)} />
      )}

      {configured && list.length === 0 && !isPicking && (
        <EmptyState icon={Landmark} title="No bank connected yet" />
      )}

      {list.map((c) => {
        const days = daysUntil(c.validUntil);
        const needsRenewal = c.status === "expired" || (days !== null && days <= renewSoonDays);
        return (
          <Card key={c.id} className="overflow-hidden">
            <View className="gap-1 px-4 pt-4 pb-3">
              <Text className="text-base font-semibold">{c.bankName}</Text>
              <Text variant="caption">
                {statusLabels[c.status]}
                {c.validUntil ? ` · consent until ${formatDate(c.validUntil)}` : ""}
                {c.lastSynced ? ` · synced ${formatDateTime(c.lastSynced)}` : ""}
              </Text>
              {c.lastError && <Text className="text-sm text-destructive">{c.lastError}</Text>}
            </View>
            {c.accounts.map((account) => (
              <View key={account.id}>
                <Divider />
                <BankAccountRow
                  account={account}
                  canEdit={isOwner}
                  onChanged={() => connections.refetch()}
                />
              </View>
            ))}
            <Divider />
            <View className="flex-row gap-2 p-3">
              {c.status === "active" && (
                <Button
                  variant="outline"
                  size="sm"
                  icon={RefreshCw}
                  className="flex-1"
                  isLoading={busy === `sync-${c.id}`}
                  onPress={() => sync(c)}
                >
                  Sync now
                </Button>
              )}
              {isOwner && needsRenewal && (
                <Button
                  size="sm"
                  className="flex-1"
                  isLoading={busy === `connect-${c.bankName}`}
                  onPress={() => connect({ name: c.bankName, country: c.country })}
                >
                  Renew
                </Button>
              )}
              {isOwner && (
                <Button variant="ghost" size="sm" className="flex-1" onPress={() => disconnect(c)}>
                  Disconnect
                </Button>
              )}
            </View>
          </Card>
        );
      })}
    </Page>
  );
}

interface BankPickerProps {
  busy: string | null;
  onConnect: (bank: { name: string; country: string }) => void;
  onCancel: () => void;
}

/** Country, then a bank: starts the consent at the bank. */
function BankPicker({ busy, onConnect, onCancel }: BankPickerProps) {
  const [country, setCountry] = useState("AT");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim().toLowerCase(), 200);
  const banks = useQuery({
    queryKey: ["banks", country],
    queryFn: () => api.get<BankOption[]>("/api/bank/banks", { country }),
    staleTime: 60 * 60_000,
  });
  const shown = (banks.data ?? []).filter((b) => b.name.toLowerCase().includes(query)).slice(0, 40);

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">Connect a bank</Text>
        <Button variant="ghost" size="sm" onPress={onCancel}>
          Cancel
        </Button>
      </View>
      <ChipPicker
        wrap
        label="Country"
        value={country}
        options={bankCountries.map((c) => ({ value: c.code, label: c.label }))}
        onChange={setCountry}
      />
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Search banks"
        accessibilityLabel="Search banks"
      />
      {banks.isLoading ? (
        <LoadingRows count={3} />
      ) : banks.error ? (
        <ErrorState error={banks.error} onRetry={() => banks.refetch()} />
      ) : shown.length === 0 ? (
        <Text className="text-sm text-muted-foreground">
          No bank found. Try another name or country.
        </Text>
      ) : (
        <View className="-mx-4">
          {shown.map((bank) => (
            <ListRow
              key={bank.name}
              label={bank.name}
              description={bank.beta ? "Beta" : null}
              onPress={busy ? undefined : () => onConnect(bank)}
              trailing={
                busy === `connect-${bank.name}` ? (
                  <Text variant="caption">Opening…</Text>
                ) : undefined
              }
            />
          ))}
        </View>
      )}
    </Card>
  );
}

interface BankAccountRowProps {
  account: BankAccount;
  canEdit: boolean;
  onChanged: () => void;
}

const NONE = "none";
const NEW = "new";

/** One bank account: which tracker account it books into, and whether it syncs. */
function BankAccountRow({ account, canEdit, onChanged }: BankAccountRowProps) {
  const { data: accounts } = useAccounts();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);

  const patch = async (body: Record<string, unknown>) => {
    setIsSaving(true);
    try {
      const { sync } = await api.patch<{ sync: SyncOutcome | null }>(
        `/api/bank/accounts/${account.id}`,
        body,
      );
      if (sync) notify(summarizeSync(sync));
      if (body.createAccountName) queryClient.invalidateQueries({ queryKey: ["accounts"] });
      onChanged();
    } catch (err) {
      notifyError(err);
    } finally {
      setIsSaving(false);
    }
  };

  const options = [
    { value: NONE, label: "Not imported" },
    ...(accounts ?? []).map((a) => ({ value: a.id, label: a.name })),
    ...(canEdit ? [{ value: NEW, label: `+ New “${account.name}”` }] : []),
  ];
  const choose = (value: string) => {
    if (value === NEW) patch({ createAccountName: account.name });
    else patch({ accountId: value === NONE ? null : value });
  };

  return (
    <View className="gap-2 px-4 py-3" style={isSaving ? { opacity: 0.6 } : undefined}>
      <View className="flex-row items-start gap-3">
        <View className="flex-1">
          <Text className="text-base font-medium">{account.name}</Text>
          <Text variant="caption">
            {[account.iban, account.details].filter(Boolean).join(" · ")}
          </Text>
          {account.lastError && (
            <Text className="text-xs text-destructive">{account.lastError}</Text>
          )}
        </View>
        {account.balance !== null && (
          <Text className="text-sm font-medium">{formatCurrency(account.balance)}</Text>
        )}
      </View>
      <Text variant="caption">Books into</Text>
      {canEdit ? (
        <ChipPicker
          wrap
          label={`Account for ${account.name}`}
          value={account.accountId ?? NONE}
          options={options}
          onChange={choose}
        />
      ) : (
        <Text className="text-sm">
          {accounts?.find((a) => a.id === account.accountId)?.name ?? "Not imported"}
        </Text>
      )}
      {account.accountId && (
        <View className="flex-row items-center justify-between">
          <Text className="text-sm">Sync automatically</Text>
          <Switch
            accessibilityLabel={`Sync ${account.name}`}
            value={account.syncEnabled}
            disabled={!canEdit || isSaving}
            onValueChange={(syncEnabled) => patch({ syncEnabled })}
          />
        </View>
      )}
    </View>
  );
}
