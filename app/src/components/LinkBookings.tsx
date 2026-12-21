import { t } from "@/lib/i18n";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";

import type { TransactionPage } from "@/lib/transactionQuery";

import { api } from "~/lib/api";
import { notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useDebounced } from "~/lib/useDebounced";

import { Amount } from "./Amount";
import { LoadingRows } from "./States";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Text } from "./ui/text";

interface LinkBookingsProps {
  /** Takes `{ transactionIds }` by POST, as trips and budgets do. */
  endpoint: string;
  startDate: string | null;
  endDate: string | null;
  linked: string[];
  onDone: () => void;
}

/** The web's LinkBookingsDialog: search bookings, in the dates when there are some, and add them. */
export function LinkBookings({ endpoint, startDate, endDate, linked, onDone }: LinkBookingsProps) {
  const [search, setSearch] = useState("");
  const query = useDebounced(search, 300);
  const results = useQuery({
    queryKey: ["link-candidates", endpoint, query],
    queryFn: () =>
      api.get<TransactionPage>("/api/transactions", {
        search: query || undefined,
        startDate: query ? undefined : (startDate ?? undefined),
        endDate: query ? undefined : (endDate ?? startDate ?? undefined),
        perPage: 30,
      }),
  });
  const link = useMutation({
    mutationFn: (transactionId: string) => api.post(endpoint, { transactionIds: [transactionId] }),
    onSuccess: () => invalidateMoney(),
    onError: (err) => notifyError(err),
  });

  const rows = (results.data?.data ?? []).filter(
    (r) => r.type !== "transfer" && !linked.includes(r.id),
  );

  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">{t("Add bookings")}</Text>
        <Button variant="ghost" size="sm" onPress={onDone}>
          {t("Done")}
        </Button>
      </View>
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder={startDate ? t("Search all bookings") : t("Search bookings")}
        accessibilityLabel={t("Search bookings")}
      />
      {!query && startDate && (
        <Text variant="caption">
          {t("Showing bookings within these dates. Tap one to add it.")}
        </Text>
      )}
      {results.isLoading ? (
        <LoadingRows count={3} />
      ) : rows.length === 0 ? (
        <Text className="text-sm text-muted-foreground">{t("No bookings to add.")}</Text>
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
