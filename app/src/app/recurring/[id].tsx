import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { parseAmountInput, toAmountInput } from "@/lib/amountInput";
import { toDateString } from "@/lib/format";
import type { RecurringTemplate } from "@/shared/types";

import { DateField } from "~/components/DateField";
import { Page } from "~/components/Page";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Field, Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useRecurring } from "~/lib/queries";

/** One recurring series: rename it, change the amount, end it, or delete it. */
export default function RecurringDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, isLoading, refetch } = useRecurring();
  const series = data?.find((s) => s.id === id);

  if (isLoading) return <LoadingRows />;
  if (error || !series) return <ErrorState error={error} onRetry={() => refetch()} />;
  return <SeriesForm series={series} />;
}

function SeriesForm({ series }: { series: RecurringTemplate }) {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(series.description);
  const [amount, setAmount] = useState(toAmountInput(series.amount));
  const [hasEnd, setHasEnd] = useState(Boolean(series.endDate));
  const [endDate, setEndDate] = useState(series.endDate ?? toDateString(new Date()));
  const [isSaving, setIsSaving] = useState(false);
  const parsed = parseAmountInput(amount);

  const done = async () => {
    await invalidateMoney();
    await queryClient.invalidateQueries({ queryKey: ["recurring"] });
    router.back();
  };

  const save = async () => {
    setIsSaving(true);
    try {
      await api.patch(`/api/recurring/${series.id}`, {
        description: description.trim(),
        amount: parsed,
        endDate: hasEnd ? endDate : null,
      });
      await done();
    } catch (err) {
      notifyError(err);
    } finally {
      setIsSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${series.description}?`,
      message: "Bookings it already made stay as single bookings.",
      confirmLabel: "Delete series",
      isDestructive: true,
    });
    if (!ok) return;
    try {
      await api.delete(`/api/recurring/${series.id}`);
      await done();
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <Page>
      <Card className="gap-4 p-4">
        <Field label="Description">
          <Input value={description} onChangeText={setDescription} />
        </Field>
        <Field label="Amount">
          <Input value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        </Field>
        <View className="flex-row items-center justify-between">
          <Text variant="label">Ends</Text>
          <Switch value={hasEnd} onValueChange={setHasEnd} accessibilityLabel="Ends" />
        </View>
        {hasEnd && (
          <Field label="Last payment on or before">
            <DateField label="End date" value={endDate} onChange={setEndDate} />
          </Field>
        )}
        <Button isLoading={isSaving} disabled={!description.trim() || !(parsed > 0)} onPress={save}>
          Save
        </Button>
      </Card>
      <Button variant="outline" icon={Trash2} onPress={remove}>
        Delete series
      </Button>
    </Page>
  );
}
