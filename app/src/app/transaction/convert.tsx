import { t } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { searchToLink } from "@/lib/recurring/search";
import { parseRepeatKey, repeatKey, repeatLabel, repeatPresets } from "@/lib/recurring/summary";
import type { Transaction } from "@/shared/types";

import { Amount } from "~/components/Amount";
import { ChipPicker } from "~/components/ChipPicker";
import { DateField } from "~/components/DateField";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { Text } from "~/components/ui/text";
import { track } from "~/lib/analytics";
import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";

/** The web's "Make recurring": a series from one booking, with the earlier ones linked. */
export default function ConvertToRecurring() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const source = useQuery({
    queryKey: ["transaction", id],
    queryFn: () => api.get<Transaction>(`/api/transactions/${id}`),
  });
  if (source.isLoading) return <LoadingRows count={4} />;
  if (source.error || !source.data) {
    return <ErrorState error={source.error} onRetry={() => source.refetch()} />;
  }
  return <ConvertForm source={source.data} />;
}

function ConvertForm({ source }: { source: Transaction }) {
  const [name, setName] = useState(source.description);
  const [repeat, setRepeat] = useState(repeatKey("monthly", 1));
  const [startDate, setStartDate] = useState(source.date);
  const [endDate, setEndDate] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const similar = useQuery({
    queryKey: ["similar", source.id],
    queryFn: () =>
      api.post<{ similar: Transaction[] }>("/api/recurring/detect-similar", {
        transactionId: source.id,
      }),
  });
  const [added, setAdded] = useState<Transaction[]>([]);
  const candidates = [...(similar.data?.similar ?? []), ...added];
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Transaction[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const search = async () => {
    if (!query.trim()) return;
    setIsSearching(true);
    try {
      setResults(await searchToLink(api, query, source, candidates));
    } catch (err) {
      notifyError(err, t("Search failed"));
    } finally {
      setIsSearching(false);
    }
  };

  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async () => {
    if (!name.trim()) return setError(t("Give the series a name."));
    setIsSaving(true);
    setError(null);
    try {
      await api.post("/api/recurring/convert", {
        transactionId: source.id,
        description: name.trim(),
        amount: Math.abs(source.amount),
        category: source.category,
        ...parseRepeatKey(repeat),
        startDate,
        endDate: endDate || null,
        accountId: source.accountId,
        additionalTransactionIds: candidates.map((tx) => tx.id).filter((id) => !excluded.has(id)),
      });
      track("recurring_created", { source: "transaction" });
      notify(t("{name} is now a series", { name: name.trim() }));
      await invalidateMoney();
      router.dismiss(2);
    } catch (err) {
      setError(errorMessage(err, t("Could not create the recurring series")));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Page>
      <Card className="gap-4 p-4">
        <Text variant="caption">
          {t("Create a series from this booking and link the earlier ones.")}
        </Text>
        <Field label={t("Name")}>
          <Input value={name} onChangeText={setName} accessibilityLabel={t("Name")} />
        </Field>
        <Field label={t("Repeats")}>
          <ChipPicker
            wrap
            label={t("Repeats")}
            value={repeat}
            options={repeatPresets.map((p) => ({
              value: repeatKey(p.frequency, p.interval),
              label: repeatLabel(p.frequency, p.interval),
            }))}
            onChange={setRepeat}
          />
        </Field>
        <Field label={t("Starts")}>
          <DateField label={t("Starts")} value={startDate} onChange={setStartDate} />
        </Field>
        <View className="flex-row items-center justify-between">
          <Text variant="label">{t("Ends")}</Text>
          <Switch
            accessibilityLabel={t("Ends")}
            value={endDate !== ""}
            onValueChange={(on) => setEndDate(on ? startDate : "")}
          />
        </View>
        {endDate !== "" && <DateField label={t("Ends")} value={endDate} onChange={setEndDate} />}
      </Card>

      <Card className="gap-1 p-4">
        <Text variant="label">{t("Earlier bookings of it")}</Text>
        {similar.isLoading ? (
          <LoadingRows count={2} />
        ) : candidates.length === 0 ? (
          <Text variant="caption">{t("No similar bookings found.")}</Text>
        ) : (
          candidates.map((tx) => (
            <View key={tx.id} className="min-h-12 flex-row items-center gap-3">
              <Switch
                accessibilityLabel={t("Link {description} on {date}", {
                  description: tx.description,
                  date: formatDate(tx.date),
                })}
                value={!excluded.has(tx.id)}
                onValueChange={() => toggle(tx.id)}
              />
              <View className="flex-1">
                <Text className="text-sm" numberOfLines={1}>
                  {tx.description}
                </Text>
                <Text variant="caption">{formatDate(tx.date)}</Text>
              </View>
              <Amount value={tx.amount} kind={tx.type} />
            </View>
          ))
        )}
        <View className="flex-row gap-2 pt-3">
          <Input
            className="flex-1"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            accessibilityLabel={t("Search other bookings")}
            placeholder={t("Find another booking")}
            returnKeyType="search"
          />
          <Button variant="outline" onPress={search} isLoading={isSearching}>
            {t("Search")}
          </Button>
        </View>
        {results?.length === 0 && <Text variant="caption">{t("Nothing else found.")}</Text>}
        {results?.map((tx) => (
          <Button
            key={tx.id}
            variant="outline"
            className="h-auto justify-between py-2"
            onPress={() => {
              setAdded((prev) => [...prev, tx]);
              setResults((prev) => prev?.filter((r) => r.id !== tx.id) ?? null);
            }}
          >
            <View className="flex-1">
              <Text className="text-sm font-medium" numberOfLines={1}>
                {tx.description}
              </Text>
              <Text variant="caption">{formatDate(tx.date)}</Text>
            </View>
            <Amount value={tx.amount} kind={tx.type} />
          </Button>
        ))}
      </Card>

      {error && (
        <View accessibilityRole="alert" className="rounded-md bg-expense-soft p-3">
          <Text className="text-sm text-expense">{error}</Text>
        </View>
      )}
      <Button isLoading={isSaving} disabled={similar.isLoading} onPress={submit}>
        {t("Create series")}
      </Button>
    </Page>
  );
}
