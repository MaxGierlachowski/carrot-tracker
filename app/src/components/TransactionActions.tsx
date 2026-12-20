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
export function TransactionActions({ transaction: t }: { transaction: Transaction }) {
  const [picking, setPicking] = useState<"trip" | "series" | null>(null);
  const trips = useTrips();
  const series = useRecurring();
  const other = t.type === "expense" ? "income" : "expense";
  const matchingSeries = (series.data ?? []).filter((s) => s.type === t.type);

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

  const changeType = async () => {
    const ok = await confirm({
      title: `Change to ${other}?`,
      message: `${t.description} becomes ${other === "income" ? "an income" : "an expense"}. Its category resets to Other, since categories belong to one direction.`,
      confirmLabel: `Change to ${other}`,
    });
    if (ok) {
      await run(
        () => api.patch(`/api/transactions/${t.id}`, { type: other, category: "other" }),
        `Changed to ${other}`,
      );
    }
  };

  const actions = [
    { icon: ArrowLeftRight, label: `Change to ${other}`, onPress: changeType },
    { icon: Plane, label: "Assign to trip", onPress: () => setPicking("trip") },
    ...(t.recurringId
      ? []
      : [
          { icon: ListPlus, label: "Add to a series", onPress: () => setPicking("series") },
          {
            icon: Repeat,
            label: "Make recurring",
            onPress: () => router.push({ pathname: "/transaction/convert", params: { id: t.id } }),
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

      <Sheet title="Assign to trip" isOpen={picking === "trip"} onClose={() => setPicking(null)}>
        {(trips.data?.trips ?? []).map((trip) => (
          <SheetOption
            key={trip.id}
            label={trip.title}
            onPress={() =>
              run(
                () => api.post(`/api/trips/${trip.id}/transactions`, { transactionIds: [t.id] }),
                `Added to ${trip.title}`,
              )
            }
          />
        ))}
        {trips.data?.trips.length === 0 && (
          <SheetOption label="No trips yet" onPress={() => setPicking(null)} />
        )}
      </Sheet>

      <Sheet title="Add to a series" isOpen={picking === "series"} onClose={() => setPicking(null)}>
        {matchingSeries.map((s) => (
          <SheetOption
            key={s.id}
            label={s.description}
            onPress={() =>
              run(
                () => api.post(`/api/recurring/${s.id}/assign`, { transactionId: t.id }),
                `Added to ${s.description}`,
              )
            }
          />
        ))}
        {matchingSeries.length === 0 && (
          <SheetOption label="No series of this type yet" onPress={() => setPicking(null)} />
        )}
      </Sheet>
    </Card>
  );
}
