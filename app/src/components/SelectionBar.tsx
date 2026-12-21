import { type Message, msg, t, tn } from "@/lib/i18n";
import { useState } from "react";
import { View } from "react-native";

import { bulkChange } from "@/lib/bulk";
import type { BulkAction } from "@/shared/types";

import { api } from "~/lib/api";
import { confirm, notify, notifyError } from "~/lib/feedback";
import { useAccounts, useCategories, useTrips } from "~/lib/queries";
import { invalidateMoney } from "~/lib/queryClient";

import { Sheet, SheetOption } from "./Sheet";
import { Button } from "./ui/button";
import { Text } from "./ui/text";

type ValueAction = Exclude<BulkAction, "delete">;

const sheetTitles: Record<ValueAction, Message> = {
  setCategory: msg("Set category"),
  setAccount: msg("Move to account"),
  assignTrip: msg("Add to trip"),
};

interface SelectionBarProps {
  ids: string[];
  onDone: () => void;
}

/** The web's selection bar: set a category, move, add to a trip or delete many at once. */
export function SelectionBar({ ids, onDone }: SelectionBarProps) {
  const [sheet, setSheet] = useState<ValueAction | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const { data: categories = [] } = useCategories();
  const { data: accounts = [] } = useAccounts();
  const { data: trips } = useTrips();

  const run = async (action: BulkAction, value?: string) => {
    setSheet(null);
    setIsBusy(true);
    try {
      notify(await bulkChange(api, action, ids, value));
      invalidateMoney();
      onDone();
    } catch (err) {
      notifyError(err, t("The change did not go through"));
    } finally {
      setIsBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: tn("Delete {count} transaction?", "Delete {count} transactions?", ids.length),
      message: t("They are removed for everyone in this tracker."),
      confirmLabel: t("Delete"),
      isDestructive: true,
    });
    if (ok) void run("delete");
  };

  const options =
    sheet === "setCategory"
      ? categories.map((c) => ({ value: c.name, label: `${c.emoji} ${c.name}`, detail: c.type }))
      : sheet === "setAccount"
        ? accounts.map((a) => ({ value: a.id, label: a.name, detail: undefined }))
        : (trips?.trips ?? []).map((tx) => ({ value: tx.id, label: tx.title, detail: undefined }));

  const isEmpty = ids.length === 0;
  return (
    <View className="gap-2 border-t border-border bg-card px-4 pt-3 pb-6">
      <Text variant="label">
        {isEmpty ? t("Tap bookings to select them") : t("{count} selected", { count: ids.length })}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {(Object.keys(sheetTitles) as ValueAction[]).map((action) => (
          <Button
            key={action}
            size="sm"
            variant="outline"
            disabled={isEmpty || isBusy}
            onPress={() => setSheet(action)}
          >
            {t(sheetTitles[action])}
          </Button>
        ))}
        <Button size="sm" variant="destructive" disabled={isEmpty || isBusy} onPress={remove}>
          {t("Delete")}
        </Button>
      </View>
      <Sheet
        title={sheet ? t(sheetTitles[sheet]) : ""}
        isOpen={sheet !== null}
        onClose={() => setSheet(null)}
      >
        {options.map((o) => (
          <SheetOption
            key={o.value}
            label={o.label}
            detail={o.detail}
            onPress={() => sheet && void run(sheet, o.value)}
          />
        ))}
      </Sheet>
    </View>
  );
}
