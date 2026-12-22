import { changeTypeTexts } from "@/lib/changeType";
import { t } from "@/lib/i18n";
import { router } from "expo-router";
import { ArrowLeftRight, ListPlus, Plane, Repeat } from "lucide-react-native";
import { Fragment, useState } from "react";

import type { Transaction } from "@/shared/types";

import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { invalidateMoney } from "~/lib/queryClient";
import { useRecurring, useTrips } from "~/lib/queries";

import { Divider, ListRow } from "./ListRow";
import { Sheet, SheetOption } from "./Sheet";
import { Card } from "./ui/card";

/** The web's row menu for one booking: type, trip, series. */
export function TransactionActions({ transaction: tx }: { transaction: Transaction }) {
  const [picking, setPicking] = useState<"trip" | "series" | null>(null);
  const trips = useTrips();
  const series = useRecurring();
  const other = tx.type === "expense" ? "income" : "expense";
  const matchingSeries = (series.data ?? []).filter((s) => s.type === tx.type);

  const run = async (task: () => Promise<unknown>, message: string) => {
    setPicking(null);
    try {
      await task();
      notify(message);
      await invalidateMoney();
      router.back();
    } catch (err) {
      notifyError(err);
    }
  };

  const texts = changeTypeTexts(other, tx.description);
  const changeType = async () => {
    const ok = await confirm({
      title: texts.title,
      message: texts.description,
      confirmLabel: texts.action,
    });
    if (ok) {
      await run(
        () => api.patch(`/api/transactions/${tx.id}`, { type: other, category: "other" }),
        texts.done,
      );
    }
  };

  const actions = [
    { icon: ArrowLeftRight, label: texts.action, onPress: changeType },
    { icon: Plane, label: t("Assign to trip"), onPress: () => setPicking("trip") },
    ...(tx.recurringId
      ? []
      : [
          { icon: ListPlus, label: t("Add to a series"), onPress: () => setPicking("series") },
          {
            icon: Repeat,
            label: t("Make recurring"),
            onPress: () => router.push({ pathname: "/transaction/convert", params: { id: tx.id } }),
          },
        ]),
  ];

  return (
    <Card className="overflow-hidden">
      {actions.map((action, index) => (
        <Fragment key={action.label}>
          {index > 0 && <Divider />}
          <ListRow icon={action.icon} label={action.label} onPress={action.onPress} />
        </Fragment>
      ))}

      <Sheet
        title={t("Assign to trip")}
        isOpen={picking === "trip"}
        onClose={() => setPicking(null)}
      >
        {(trips.data?.trips ?? []).map((trip) => (
          <SheetOption
            key={trip.id}
            label={trip.title}
            onPress={() =>
              run(
                () => api.post(`/api/trips/${trip.id}/transactions`, { transactionIds: [tx.id] }),
                t("Added to {title}", { title: trip.title }),
              )
            }
          />
        ))}
        {trips.data?.trips.length === 0 && (
          <SheetOption label={t("No trips yet")} onPress={() => setPicking(null)} />
        )}
      </Sheet>

      <Sheet
        title={t("Add to a series")}
        isOpen={picking === "series"}
        onClose={() => setPicking(null)}
      >
        {matchingSeries.map((s) => (
          <SheetOption
            key={s.id}
            label={s.description}
            onPress={() =>
              run(
                () => api.post(`/api/recurring/${s.id}/assign`, { transactionId: tx.id }),
                t("Added to {description}", { description: s.description }),
              )
            }
          />
        ))}
        {matchingSeries.length === 0 && (
          <SheetOption label={t("No series of this type yet")} onPress={() => setPicking(null)} />
        )}
      </Sheet>
    </Card>
  );
}
