import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Store, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import type { MerchantBackfillResult, MerchantBackfillStatus } from "@/shared/types";

import { Page } from "~/components/Page";
import { Button } from "~/components/ui/button";
import { Card, CardHeader } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { notify, notifyError } from "~/lib/feedback";
import { useCurrentTracker } from "~/lib/queries";

interface ClearResult {
  transactionsDeleted: number;
  seriesDeleted: number;
}

/** Settings · Admin and data: merchant logos for old bookings, and deleting every booking. */
export default function Admin() {
  const { tracker } = useCurrentTracker();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState("");
  const [isClearing, setIsClearing] = useState(false);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const status = useQuery({
    queryKey: ["backfill-merchants"],
    queryFn: () => api.get<MerchantBackfillStatus>("/api/admin/backfill-merchants"),
  });

  // The server works in batches; keep asking until it is through.
  const backfill = async () => {
    setIsBackfilling(true);
    try {
      let updated = 0;
      for (;;) {
        const r = await api.post<MerchantBackfillResult>("/api/admin/backfill-merchants");
        updated += r.updated;
        if (r.isComplete || r.processed === 0) break;
      }
      notify(`Merchants updated on ${updated} bookings`);
      status.refetch();
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
    } catch (err) {
      notifyError(err);
    } finally {
      setIsBackfilling(false);
    }
  };

  const clear = async () => {
    setIsClearing(true);
    try {
      const r = await api.post<ClearResult>("/api/admin/clear-data");
      notify(`Deleted ${r.transactionsDeleted} bookings and ${r.seriesDeleted} series`);
      setTyped("");
      await queryClient.resetQueries();
    } catch (err) {
      notifyError(err);
    } finally {
      setIsClearing(false);
    }
  };

  const remaining = status.data?.remaining ?? 0;

  return (
    <Page onRefresh={() => status.refetch()} isRefreshing={status.isRefetching}>
      <Card>
        <CardHeader
          title="Merchants and logos"
          description="Finds the merchant and its logo for bookings that have none yet."
        />
        <View className="gap-3 px-4 pb-4">
          <Text className="text-sm text-muted-foreground">
            {status.data
              ? `${status.data.done} of ${status.data.total} bookings done, ${remaining} left.`
              : "Checking…"}
          </Text>
          <Button
            variant="outline"
            icon={Store}
            isLoading={isBackfilling}
            disabled={remaining === 0}
            onPress={backfill}
          >
            {remaining === 0 ? "All done" : "Find merchants"}
          </Button>
        </View>
      </Card>

      <Card className="border-destructive">
        <CardHeader
          title="Delete all bookings"
          description="Removes every booking and recurring series of this tracker. This cannot be undone."
        />
        <View className="gap-3 px-4 pb-4">
          <Field label={`Type “${tracker?.name ?? ""}” to confirm`}>
            <Input value={typed} onChangeText={setTyped} autoCapitalize="none" />
          </Field>
          <Button
            variant="destructive"
            icon={Trash2}
            isLoading={isClearing}
            disabled={!tracker || typed.trim() !== tracker.name}
            onPress={clear}
          >
            Delete everything
          </Button>
        </View>
      </Card>
    </Page>
  );
}
