import { t } from "@/lib/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Wallet } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import type { Account } from "@/shared/types";

import { Divider, ListRow } from "~/components/ListRow";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notifyError } from "~/lib/feedback";
import { useAccounts } from "~/lib/queries";

interface AccountFormProps {
  account?: Account;
  onDone: () => void;
}

/** Name and IBAN of a new or existing account. */
function AccountForm({ account, onDone }: AccountFormProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(account?.name ?? "");
  const [iban, setIban] = useState(account?.iban ?? "");
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    setIsSaving(true);
    try {
      const body = { name: name.trim(), iban: iban.replace(/\s/g, "") || null };
      if (account) await api.patch(`/api/accounts/${account.id}`, body);
      else await api.post("/api/accounts", body);
      await queryClient.invalidateQueries({ queryKey: ["accounts"] });
      onDone();
    } catch (err) {
      notifyError(err);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View className="gap-3 px-5 pb-5">
      <Field label={t("Name")}>
        <Input value={name} onChangeText={setName} placeholder={t("Main account")} />
      </Field>
      <Field
        label={t("IBAN")}
        hint={t("Optional. Bank sync and imports use it to match the account.")}
      >
        <Input
          value={iban}
          onChangeText={setIban}
          autoCapitalize="characters"
          placeholder={t("AT61 ...")}
        />
      </Field>
      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onDone}>
          {t("Cancel")}
        </Button>
        <Button className="flex-1" isLoading={isSaving} disabled={!name.trim()} onPress={save}>
          {t("Save")}
        </Button>
      </View>
    </View>
  );
}

/** Settings · Accounts: where bookings are kept. */
export default function Accounts() {
  const { data, error, isLoading, refetch, isRefetching } = useAccounts();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);

  const remove = async (account: Account) => {
    const ok = await confirm({
      title: t("Delete {name}?", { name: account.name }),
      message: t("Its bookings stay in the tracker without an account."),
      confirmLabel: t("Delete"),
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/accounts/${account.id}`);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["accounts"] });
    } catch (err) {
      notifyError(err);
    }
  };

  if (isLoading) return <LoadingRows />;
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;
  const accounts = data ?? [];

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      <Card className="overflow-hidden">
        <CardHeader
          title={t("Accounts")}
          description={t("Bank accounts, cards or cash. Bookings can be filtered by account.")}
        />
        {accounts.length === 0 && editing !== "new" && (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">{t("No accounts yet.")}</Text>
        )}
        {accounts.map((account) => (
          <View key={account.id}>
            <Divider />
            {editing === account.id ? (
              <View className="gap-2 pt-3">
                <AccountForm account={account} onDone={() => setEditing(null)} />
                <Button variant="ghost" className="mx-4 mb-3" onPress={() => remove(account)}>
                  {t("Delete account")}
                </Button>
              </View>
            ) : (
              <ListRow
                icon={Wallet}
                label={account.name}
                description={account.iban}
                onPress={() => setEditing(account.id)}
              />
            )}
          </View>
        ))}
        {editing === "new" && (
          <View className="pt-3">
            <Divider />
            <View className="h-3" />
            <AccountForm onDone={() => setEditing(null)} />
          </View>
        )}
      </Card>
      {editing !== "new" && (
        <Button icon={Plus} variant="outline" onPress={() => setEditing("new")}>
          {t("Add account")}
        </Button>
      )}
    </Page>
  );
}
