import { bankNote } from "@/lib/bankNotes";
import { type Message, msg, t } from "@/lib/i18n";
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
import { formatDate, formatDateTime } from "@/lib/format";
import type { BankConnection, BankOption } from "@/shared/types";

import { ChipPicker } from "~/components/ChipPicker";
import { BankAccountRow } from "~/components/BankAccountRow";
import { IconTile } from "~/components/IconTile";
import { Divider, ListRow } from "~/components/ListRow";
import { Page } from "~/components/Page";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { connectBank, describeOutcome } from "~/lib/bankLink";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useCurrentTracker } from "~/lib/queries";
import { useDebounced } from "~/lib/useDebounced";

interface ConnectionsResponse {
  configured: boolean;
  data: BankConnection[];
}

const statusLabels: Record<BankConnection["status"], Message> = {
  pending: msg("Waiting for the bank"),
  active: msg("Connected"),
  expired: msg("Consent expired"),
  revoked: msg("Revoked"),
  error: msg("Error"),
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
      track("bank_synced");
      notify(summarizeSync(outcome));
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["summary"] });
    });

  const disconnect = async (c: BankConnection) => {
    const ok = await confirm({
      title: t("Disconnect {bankName}?", { bankName: c.bankName }),
      message: t(
        "The bank consent ends and syncing stops. Transactions already imported stay in the tracker.",
      ),
      confirmLabel: t("Disconnect"),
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
            ? t("Booked transactions sync about every 6 hours through Enable Banking (PSD2).")
            : t("Bank sync is not set up on this server yet.")}
        </Text>
      </View>

      {isOwner && configured && !isPicking && (
        <Button icon={Plus} onPress={() => setIsPicking(true)}>
          {t("Connect a bank")}
        </Button>
      )}
      {isPicking && (
        <BankPicker busy={busy} onConnect={connect} onCancel={() => setIsPicking(false)} />
      )}

      {configured && list.length === 0 && !isPicking && (
        <EmptyState icon={Landmark} title={t("No bank connected yet")} />
      )}

      {list.map((c) => {
        const days = daysUntil(c.validUntil);
        const needsRenewal = c.status === "expired" || (days !== null && days <= renewSoonDays);
        return (
          <Card key={c.id} className="overflow-hidden">
            <View className="gap-1 px-4 pt-4 pb-3">
              <Text className="text-base font-semibold">{c.bankName}</Text>
              <Text variant="caption">
                {t(statusLabels[c.status])}
                {c.validUntil
                  ? ` · ${t("consent until {date}", { date: formatDate(c.validUntil) })}`
                  : ""}
                {c.lastSynced
                  ? ` · ${t("synced {date}", { date: formatDateTime(c.lastSynced) })}`
                  : ""}
              </Text>
              {c.lastError && (
                <Text className="text-sm text-destructive">{bankNote(c.lastError)}</Text>
              )}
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
                  {t("Sync now")}
                </Button>
              )}
              {isOwner && needsRenewal && (
                <Button
                  size="sm"
                  className="flex-1"
                  isLoading={busy === `connect-${c.bankName}`}
                  onPress={() => connect({ name: c.bankName, country: c.country })}
                >
                  {t("Renew")}
                </Button>
              )}
              {isOwner && (
                <Button variant="ghost" size="sm" className="flex-1" onPress={() => disconnect(c)}>
                  {t("Disconnect")}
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
        <Text variant="heading">{t("Connect a bank")}</Text>
        <Button variant="ghost" size="sm" onPress={onCancel}>
          {t("Cancel")}
        </Button>
      </View>
      <ChipPicker
        wrap
        label={t("Country")}
        value={country}
        options={bankCountries.map((c) => ({ value: c.code, label: t(c.label) }))}
        onChange={setCountry}
      />
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder={t("Search banks")}
        accessibilityLabel={t("Search banks")}
      />
      {banks.isLoading ? (
        <LoadingRows count={3} />
      ) : banks.error ? (
        <ErrorState error={banks.error} onRetry={() => banks.refetch()} />
      ) : shown.length === 0 ? (
        <Text className="text-sm text-muted-foreground">
          {t("No bank found. Try another name or country.")}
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
                  <Text variant="caption">{t("Opening…")}</Text>
                ) : undefined
              }
            />
          ))}
        </View>
      )}
    </Card>
  );
}
