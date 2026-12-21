import { t, tn } from "@/lib/i18n";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Plane, Plus } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { toDateString } from "@/lib/format";
import { formatTripSpan, tripPhase } from "@/lib/trips";
import type { Trip } from "@/shared/types";

import { Amount } from "~/components/Amount";
import { Divider, ListRow } from "~/components/ListRow";
import { Page } from "~/components/Page";
import { EmptyState, ErrorState, LoadingRows } from "~/components/States";
import { TripForm, type TripValues } from "~/components/TripForm";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { notifyError } from "~/lib/feedback";
import { useTrips } from "~/lib/queries";

const phaseOrder = { current: 0, upcoming: 1, past: 2, undated: 3 };

/** Every trip of the tracker, the one happening now first. */
export default function Trips() {
  const { data, error, isLoading, refetch, isRefetching } = useTrips();
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const today = toDateString(new Date());

  const create = useMutation({
    mutationFn: (values: TripValues) => api.post<Trip>("/api/trips", values),
    onSuccess: (trip) => {
      setIsCreating(false);
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      router.push({ pathname: "/trips/[id]", params: { id: trip.id } });
    },
    onError: (err) => notifyError(err),
  });

  if (isLoading) return <LoadingRows />;
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />;

  const trips = [...(data?.trips ?? [])].sort(
    (a, b) =>
      phaseOrder[tripPhase(a, today)] - phaseOrder[tripPhase(b, today)] ||
      (b.startDate ?? "").localeCompare(a.startDate ?? ""),
  );
  const totalsOf = (id: string) => data?.totals.find((tx) => tx.tripId === id);

  return (
    <Page onRefresh={() => refetch()} isRefreshing={isRefetching}>
      {isCreating ? (
        <Card className="gap-4 p-4">
          <Text variant="heading">{t("New trip")}</Text>
          <TripForm
            submitLabel={t("Create trip")}
            isSaving={create.isPending}
            onSubmit={(values) => create.mutate(values)}
            onCancel={() => setIsCreating(false)}
          />
        </Card>
      ) : (
        <Button icon={Plus} onPress={() => setIsCreating(true)}>
          {t("New trip")}
        </Button>
      )}

      {trips.length === 0 ? (
        <EmptyState
          icon={Plane}
          title={t("No trips yet")}
          description={t("Group the bookings of a journey to see what it cost.")}
        />
      ) : (
        <Card className="overflow-hidden">
          {trips.map((trip, index) => {
            const totals = totalsOf(trip.id);
            const count = totals?.count ?? trip.transactionIds.length;
            const isNow = tripPhase(trip, today) === "current";
            return (
              <View key={trip.id}>
                {index > 0 && <Divider />}
                <ListRow
                  icon={Plane}
                  label={isNow ? `${trip.title} · ${t("now")}` : trip.title}
                  description={`${formatTripSpan(trip)} · ${tn("{count} booking", "{count} bookings", count)}`}
                  trailing={
                    totals && totals.expenses > 0 ? (
                      <Amount value={totals.expenses} kind="expense" />
                    ) : undefined
                  }
                  onPress={() => router.push({ pathname: "/trips/[id]", params: { id: trip.id } })}
                />
              </View>
            );
          })}
        </Card>
      )}
    </Page>
  );
}
