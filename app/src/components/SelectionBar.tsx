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

const sheetTitles: Record<ValueAction, string> = {
  setCategory: "Set category",
  setAccount: "Move to account",
  assignTrip: "Add to trip",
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
      notifyError(err, "The change did not go through");
    } finally {
      setIsBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `Delete ${ids.length} ${ids.length === 1 ? "transaction" : "transactions"}?`,
      message: "They are removed for everyone in this tracker.",
      confirmLabel: "Delete",
      isDestructive: true,
    });
    if (ok) void run("delete");
  };

  const options =
    sheet === "setCategory"
      ? categories.map((c) => ({ value: c.name, label: `${c.emoji} ${c.name}`, detail: c.type }))
      : sheet === "setAccount"
        ? accounts.map((a) => ({ value: a.id, label: a.name, detail: undefined }))
        : (trips?.trips ?? []).map((t) => ({ value: t.id, label: t.title, detail: undefined }));

  const isEmpty = ids.length === 0;
  return (
    <View className="gap-2 border-t border-border bg-card px-4 pt-3 pb-6">
      <Text variant="label">
        {isEmpty ? "Tap bookings to select them" : `${ids.length} selected`}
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
            {sheetTitles[action]}
          </Button>
        ))}
        <Button size="sm" variant="destructive" disabled={isEmpty || isBusy} onPress={remove}>
          Delete
        </Button>
      </View>
      <Sheet
        title={sheet ? sheetTitles[sheet] : ""}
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
