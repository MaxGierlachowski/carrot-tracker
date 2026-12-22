import { t } from "@/lib/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { Copy, KeyRound, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { formatDate } from "@/lib/format";
import type { ApiToken } from "@/shared/types";

import { Divider, ListRow } from "~/components/ListRow";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useCurrentTracker } from "~/lib/queries";
import { useSession } from "~/lib/session";

interface CreatedToken {
  token: ApiToken;
  secret: string;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="gap-1">
      <Text variant="label">{label}</Text>
      <View className="flex-row items-center gap-2">
        <Text
          selectable
          className="flex-1 rounded-md border border-border bg-muted px-3 py-2.5 font-mono text-xs"
        >
          {value}
        </Text>
        <Button
          variant="outline"
          size="icon"
          icon={Copy}
          accessibilityLabel={t("Copy {label}", { label })}
          onPress={async () => {
            await Clipboard.setStringAsync(value);
            notify(t("{label} copied", { label }));
          }}
        />
      </View>
    </View>
  );
}

/** Settings · Connect Claude: personal tokens for the MCP endpoint. */
export default function ConnectClaude() {
  const { serverUrl } = useSession();
  const { tracker } = useCurrentTracker();
  const [name, setName] = useState("Claude");
  const [created, setCreated] = useState<CreatedToken | null>(null);
  const tokens = useQuery({
    queryKey: ["api-tokens"],
    queryFn: () => api.get<ApiToken[]>("/api/api-tokens"),
  });

  const create = useMutation({
    mutationFn: () => api.post<CreatedToken>("/api/api-tokens", { name: name.trim() }),
    onSuccess: (result) => {
      setCreated(result);
      tokens.refetch();
    },
    onError: (err) => notifyError(err),
  });

  const revoke = async (token: ApiToken) => {
    const ok = await confirm({
      title: t("Revoke {name}?", { name: token.name }),
      message: t("Anything using this token loses access right away."),
      confirmLabel: t("Revoke"),
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/api-tokens/${token.id}`);
      tokens.refetch();
    } catch (err) {
      notifyError(err);
    }
  };

  if (tokens.isLoading) return <LoadingRows />;
  if (tokens.error) return <ErrorState error={tokens.error} onRetry={() => tokens.refetch()} />;
  const endpoint = `${serverUrl}/api/mcp`;

  return (
    <Page onRefresh={() => tokens.refetch()} isRefreshing={tokens.isRefetching}>
      <Card className="gap-4 p-4">
        <Text variant="heading">{t("Connect Claude")}</Text>
        <Text className="text-sm text-muted-foreground">
          {t(
            "Add Carrot Tracker as a custom connector in Claude with this address and a token. Claude can then read and add bookings in {name}.",
            { name: tracker?.name ?? t("this tracker") },
          )}
        </Text>
        <CopyRow label={t("Server address")} value={endpoint} />
        {created ? (
          <View className="gap-3 rounded-lg bg-brand-soft p-3">
            <Text className="text-sm font-medium text-brand-ink">
              {t("Copy the token now. It is not shown again.")}
            </Text>
            <CopyRow label={t("Token")} value={created.secret} />
            <Button variant="outline" onPress={() => setCreated(null)}>
              {t("Done")}
            </Button>
          </View>
        ) : (
          <View className="gap-3">
            <Field label={t("Token name")}>
              <Input value={name} onChangeText={setName} />
            </Field>
            <Button
              icon={Plus}
              isLoading={create.isPending}
              disabled={!name.trim()}
              onPress={() => create.mutate()}
            >
              {t("Create token")}
            </Button>
          </View>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title={t("Your tokens")} />
        {(tokens.data ?? []).length === 0 && (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">{t("No tokens yet.")}</Text>
        )}
        {(tokens.data ?? []).map((token) => (
          <View key={token.id}>
            <Divider />
            <ListRow
              icon={KeyRound}
              label={token.name}
              description={`${token.prefix}… · ${token.lastUsed ? t("last used {date}", { date: formatDate(token.lastUsed) }) : t("never used")}`}
              trailing={
                <Button variant="ghost" size="sm" onPress={() => revoke(token)}>
                  {t("Revoke")}
                </Button>
              }
            />
          </View>
        ))}
      </Card>
    </Page>
  );
}
