import { t, tn } from "@/lib/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert, View } from "react-native";

import { compactSubLine } from "@/lib/rowDisplay";
import { formatTripSpan } from "@/lib/trips";
import type { Transaction, Trip } from "@/shared/types";

import { LinkBookings } from "~/components/LinkBookings";
import { Page } from "~/components/Page";
import { StatCard } from "~/components/StatCard";
import { ErrorState, LoadingRows } from "~/components/States";
import { TransactionItem } from "~/components/TransactionItem";
import { TripForm, type TripValues } from "~/components/TripForm";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notifyError } from "~/lib/feedback";
import { useTrip } from "~/lib/queries";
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
    .filter((tx) => tx.type === "expense")
    .reduce((sum, tx) => sum + tx.amount, 0);
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));

  const remove = async () => {
    const ok = await confirm({
      title: t("Delete {title}?", { title: trip.title }),
      message: t("The bookings stay in the tracker, only the trip goes."),
      confirmLabel: t("Delete"),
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
        text: t("Open"),
        onPress: () => router.push({ pathname: "/transaction/[id]", params: { id: row.id } }),
      },
      { text: t("Remove from trip"), style: "destructive", onPress: () => unlink.mutate(row.id) },
      { text: t("Cancel"), style: "cancel" },
    ]);

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      <Stack.Screen options={{ title: trip.title }} />

      {isEditing ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">{t("Edit trip")}</Text>
          <TripForm
            trip={trip}
            submitLabel={t("Save")}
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
            label={t("Spent")}
            value={spent}
            kind="expense"
            caption={tn("{count} booking", "{count} bookings", transactions.length)}
          />
          <View className="flex-row gap-3">
            <Button
              variant="outline"
              icon={Pencil}
              className="flex-1"
              onPress={() => setIsEditing(true)}
            >
              {t("Edit")}
            </Button>
            <Button variant="outline" icon={Trash2} className="flex-1" onPress={remove}>
              {t("Delete")}
            </Button>
          </View>
        </View>
      )}

      {isLinking ? (
        <LinkBookings
          endpoint={`/api/trips/${trip.id}/transactions`}
          startDate={trip.startDate}
          endDate={trip.endDate}
          linked={trip.transactionIds}
          onDone={() => setIsLinking(false)}
        />
      ) : (
        <Button icon={Plus} onPress={() => setIsLinking(true)}>
          {t("Add bookings")}
        </Button>
      )}

      <Card className="overflow-hidden">
        <CardHeader title={t("Bookings")} />
        {sorted.length === 0 ? (
          <Text className="px-5 pb-5 text-sm text-muted-foreground">
            {t("Nothing linked yet. Add the bookings of this trip.")}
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
