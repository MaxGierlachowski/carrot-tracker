import { t } from "@/lib/i18n";
import { router, useLocalSearchParams } from "expo-router";
import { CircleStop, Trash2 } from "lucide-react-native";
import { useState } from "react";

import { toDateString } from "@/lib/format";
import { draftFromSeries } from "@/lib/recurring/draft";
import { isSeriesActive } from "@/lib/recurring/summary";
import type { RecurringTemplate } from "@/shared/types";

import { ChipPicker } from "~/components/ChipPicker";
import { Page } from "~/components/Page";
import { SeriesForm } from "~/components/SeriesForm";
import { ErrorState, LoadingRows } from "~/components/States";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Text } from "~/components/ui/text";
import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useRecurring } from "~/lib/queries";

/** One recurring series: every field of it, end, merge or delete it. */
export default function RecurringDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, isLoading, refetch } = useRecurring();
  const series = data?.find((s) => s.id === id);

  if (isLoading) return <LoadingRows />;
  if (error || !series) return <ErrorState error={error} onRetry={() => refetch()} />;
  return <SeriesDetail series={series} others={(data ?? []).filter((s) => s.id !== id)} />;
}

function SeriesDetail({
  series,
  others,
}: {
  series: RecurringTemplate;
  others: RecurringTemplate[];
}) {
  const [targetId, setTargetId] = useState<string | null>(null);
  const today = toDateString(new Date());
  const isActive = isSeriesActive(series, today);
  const targets = others.filter((s) => s.type === series.type);

  const finish = async (task: () => Promise<unknown>, message: string) => {
    try {
      await task();
      notify(message);
      await invalidateMoney();
      router.back();
    } catch (err) {
      notifyError(err);
    }
  };

  const end = () =>
    finish(
      () => api.put(`/api/recurring/${series.id}`, { endDate: today }),
      t("{description} ends today", { description: series.description }),
    );

  const remove = async () => {
    const ok = await confirm({
      title: t("Delete {description}?", { description: series.description }),
      message: t("Bookings it already made stay as single bookings."),
      confirmLabel: t("Delete series"),
      isDestructive: true,
    });
    if (ok) await finish(() => api.delete(`/api/recurring/${series.id}`), t("Series deleted"));
  };

  const merge = async (id: string) => {
    const target = targets.find((s) => s.id === id);
    const ok = await confirm({
      title: t("Merge into {description}?", { description: target?.description }),
      message: t("The bookings of {description} move to it and this series is removed.", {
        description: series.description,
      }),
      confirmLabel: t("Merge"),
    });
    if (ok) {
      await finish(
        () => api.post(`/api/recurring/${series.id}/merge`, { targetId: id }),
        t("Merged into {description}", { description: target?.description }),
      );
    }
  };

  return (
    <Page>
      <SeriesForm initial={draftFromSeries(series)} />
      {targets.length > 0 && (
        <Card className="gap-3 p-4">
          <Text variant="label">{t("Merge into another series")}</Text>
          <Text variant="caption">
            {t("For a subscription that changed its name or price and now runs twice.")}
          </Text>
          <ChipPicker
            wrap
            label={t("Merge into")}
            value={targetId ?? ""}
            options={targets.map((s) => ({ value: s.id, label: s.description }))}
            onChange={(id) => {
              setTargetId(id);
              void merge(id);
            }}
          />
        </Card>
      )}
      {isActive && (
        <Button variant="outline" icon={CircleStop} onPress={end}>
          {t("End today")}
        </Button>
      )}
      <Button variant="outline" icon={Trash2} onPress={remove}>
        {t("Delete series")}
      </Button>
    </Page>
  );
}
