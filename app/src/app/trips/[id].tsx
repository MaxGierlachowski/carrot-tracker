import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert, View } from "react-native";

import { compactSubLine } from "@/lib/rowDisplay";
import type { TransactionPage } from "@/lib/transactionQuery";
import { formatTripSpan } from "@/lib/trips";
import type { Transaction, Trip } from "@/shared/types";

import { Amount } from "~/components/Amount";
import { Page } from "~/components/Page";
import { StatCard } from "~/components/StatCard";
import { ErrorState, LoadingRows } from "~/components/States";
import { TransactionItem } from "~/components/TransactionItem";
import { TripForm, type TripValues } from "~/components/TripForm";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notifyError } from "~/lib/feedback";
import { useTrip } from "~/lib/queries";
import { useDebounced } from "~/lib/useDebounced";
import { useDescribeCategory } from "~/lib/useDescribeCategory";

/** One trip: what it cost, its bookings, and adding more. */
export default function TripDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, isLoading, refetch, isRefetching } = useTrip(id);
  const queryClient = useQueryClient();
  const describe = useDescribeCategory();
  const [isEditing, setIsEditing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["trips"] });

  const save = useMutation({
    mutationFn: (values: TripValues) => api.patch<Trip>(`/api/trips/${id}`, values),
    onSuccess: () => {
      setIsEditing(false);
      refresh();
    },
    onError: (err) => notifyError(err),
  });

  const unlink = useMutation({
    mutationFn: (transactionId: string) =>
      api.delete(`/api/trips/${id}/transactions`, { transactionIds: [transactionId] }),
    onSuccess: refresh,
    onError: (err) => notifyError(err),
  });

  if (isLoading) return <LoadingRows />;
  if (error || !data) return <ErrorState error={error} onRetry={() => refetch()} />;
  const { trip, transactions } = data;

  const spent = transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));

  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${trip.title}?`,
      message: "The bookings stay in the tracker, only the trip goes.",
      confirmLabel: "Delete",
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/trips/${id}`);
      refresh();
      router.back();
    } catch (err) {
      notifyError(err);
    }
  };

  const openRow = (row: Transaction) =>
    Alert.alert(row.description, undefined, [
      {
        text: "Open",
        onPress: () => router.push({ pathname: "/transaction/[id]", params: { id: row.id } }),
      },
      { text: "Remove from trip", style: "destructive", onPress: () => unlink.mutate(row.id) },
      { text: "Cancel", style: "cancel" },
    ]);

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      <Stack.Screen options={{ title: trip.title }} />

      {isEditing ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">Edit trip</Text>
          <TripForm
            trip={trip}
            submitLabel="Save"
            isSaving={save.isPending}
            onSubmit={(values) => save.mutate(values)}
            onCancel={() => setIsEditing(false)}
          />
        </Card>
      ) : (
        <View className="gap-3">
          <Text className="text-sm text-muted-foreground">{formatTripSpan(trip)}</Text>
          {trip.description && <Text className="text-base">{trip.description}</Text>}
          <StatCard
            label="Spent"
            value={spent}
            kind="expense"
            caption={`${transactions.length} ${transactions.length === 1 ? "booking" : "bookings"}`}
          />
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              icon={Pencil}
              className="flex-1"
              onPress={() => setIsEditing(true)}
            >
              Edit
            </Button>
            <Button variant="outline" icon={Trash2} className="flex-1" onPress={remove}>
              Delete
            </Button>
          </View>
        </View>
      )}

      {isLinking ? (
        <LinkBookings trip={trip} linked={trip.transactionIds} onDone={() => setIsLinking(false)} />
      ) : (
        <Button icon={Plus} onPress={() => setIsLinking(true)}>
          Add bookings
        </Button>
      )}

      <Card className="overflow-hidden">
        <CardHeader title="Bookings" />
        {sorted.length === 0 ? (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">
            Nothing linked yet. Add the bookings of this trip.
          </Text>
        ) : (
          <View className="border-t border-border">
            {sorted.map((row) => (
              <TransactionItem
                key={row.id}
                row={row}
                sub={compactSubLine(row, describe)}
                onPress={() => openRow(row)}
              />
            ))}
          </View>
        )}
      </Card>
    </Page>
  );
}

interface LinkBookingsProps {
  trip: Trip;
  linked: string[];
  onDone: () => void;
}

/** Search bookings, in the trip's dates when it has them, and add them with a tap. */
function LinkBookings({ trip, linked, onDone }: LinkBookingsProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const query = useDebounced(search, 300);
  const results = useQuery({
    queryKey: ["trip-candidates", trip.id, query],
    queryFn: () =>
      api.get<TransactionPage>("/api/transactions", {
        search: query || undefined,
        startDate: query ? undefined : (trip.startDate ?? undefined),
        endDate: query ? undefined : (trip.endDate ?? trip.startDate ?? undefined),
        perPage: 30,
      }),
  });
  const link = useMutation({
    mutationFn: (transactionId: string) =>
      api.post(`/api/trips/${trip.id}/transactions`, { transactionIds: [transactionId] }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trips"] }),
    onError: (err) => notifyError(err),
  });

  const rows = (results.data?.data ?? []).filter(
    (r) => r.type !== "transfer" && !linked.includes(r.id),
  );

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">Add bookings</Text>
        <Button variant="ghost" size="sm" onPress={onDone}>
          Done
        </Button>
      </View>
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder={trip.startDate ? "Search all bookings" : "Search bookings"}
        accessibilityLabel="Search bookings"
      />
      {!query && trip.startDate && (
        <Text variant="caption">Showing bookings within the trip dates. Tap one to add it.</Text>
      )}
      {results.isLoading ? (
        <LoadingRows count={3} />
      ) : rows.length === 0 ? (
        <Text className="text-sm text-muted-foreground">No bookings to add.</Text>
      ) : (
        rows.map((row) => (
          <Button
            key={row.id}
            variant="outline"
            className="h-auto justify-between py-2"
            disabled={link.isPending}
            onPress={() => link.mutate(row.id)}
          >
            <View className="flex-1">
              <Text className="text-sm font-medium" numberOfLines={1}>
                {row.description}
              </Text>
              <Text variant="caption">{row.date}</Text>
            </View>
            <Amount value={row.amount} kind={row.type} />
          </Button>
        ))
      )}
    </Card>
  );
}
