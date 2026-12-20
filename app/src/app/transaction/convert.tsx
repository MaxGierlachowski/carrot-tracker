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
      notifyError(err, "Search failed");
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
    if (!name.trim()) return setError("Give the series a name.");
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
        additionalTransactionIds: candidates.map((t) => t.id).filter((id) => !excluded.has(id)),
      });
      notify(`${name.trim()} is now a series`);
      await invalidateMoney();
      router.dismiss(2);
    } catch (err) {
      setError(errorMessage(err, "Could not create the recurring series"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Page>
      <Card className="gap-4 p-4">
        <Text variant="caption">Create a series from this booking and link the earlier ones.</Text>
        <Field label="Name">
          <Input value={name} onChangeText={setName} accessibilityLabel="Name" />
        </Field>
        <Field label="Repeats">
          <ChipPicker
            wrap
            label="Repeats"
            value={repeat}
            options={repeatPresets.map((p) => ({
              value: repeatKey(p.frequency, p.interval),
              label: repeatLabel(p.frequency, p.interval),
            }))}
            onChange={setRepeat}
          />
        </Field>
        <Field label="Starts">
          <DateField label="Starts" value={startDate} onChange={setStartDate} />
        </Field>
        <View className="flex-row items-center justify-between">
          <Text variant="label">Ends</Text>
          <Switch
            accessibilityLabel="Ends"
            value={endDate !== ""}
            onValueChange={(on) => setEndDate(on ? startDate : "")}
          />
        </View>
        {endDate !== "" && <DateField label="Ends" value={endDate} onChange={setEndDate} />}
      </Card>

      <Card className="gap-1 p-4">
        <Text variant="label">Earlier bookings of it</Text>
        {similar.isLoading ? (
          <LoadingRows count={2} />
        ) : candidates.length === 0 ? (
          <Text variant="caption">No similar bookings found.</Text>
        ) : (
          candidates.map((t) => (
            <View key={t.id} className="min-h-12 flex-row items-center gap-3">
              <Switch
                accessibilityLabel={`Link ${t.description} on ${formatDate(t.date)}`}
                value={!excluded.has(t.id)}
                onValueChange={() => toggle(t.id)}
              />
              <View className="flex-1">
                <Text className="text-sm" numberOfLines={1}>
                  {t.description}
                </Text>
                <Text variant="caption">{formatDate(t.date)}</Text>
              </View>
              <Amount value={t.amount} kind={t.type} />
            </View>
          ))
        )}
        <View className="flex-row gap-2 pt-3">
          <Input
            className="flex-1"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            accessibilityLabel="Search other bookings"
            placeholder="Find another booking"
            returnKeyType="search"
          />
          <Button variant="outline" onPress={search} isLoading={isSearching}>
            Search
          </Button>
        </View>
        {results?.length === 0 && <Text variant="caption">Nothing else found.</Text>}
        {results?.map((t) => (
          <Button
            key={t.id}
            variant="outline"
            className="h-auto justify-between py-2"
            onPress={() => {
              setAdded((prev) => [...prev, t]);
              setResults((prev) => prev?.filter((r) => r.id !== t.id) ?? null);
            }}
          >
            <View className="flex-1">
              <Text className="text-sm font-medium" numberOfLines={1}>
                {t.description}
              </Text>
              <Text variant="caption">{formatDate(t.date)}</Text>
            </View>
            <Amount value={t.amount} kind={t.type} />
          </Button>
        ))}
      </Card>

      {error && (
        <View accessibilityRole="alert" className="rounded-md bg-expense-soft p-3">
          <Text className="text-sm text-expense">{error}</Text>
        </View>
      )}
      <Button isLoading={isSaving} disabled={similar.isLoading} onPress={submit}>
        Create series
      </Button>
    </Page>
  );
}
