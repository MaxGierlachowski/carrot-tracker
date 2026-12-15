import { useMemo } from "react";

import { useApi } from "@/hooks/useApi";
import { useCategories } from "@/hooks/useCategories";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import type { Id, RecurringTemplate, Trip } from "@/shared/types";

export interface CategoryDisplay {
  name: string;
  label: string;
  emoji: string;
}

/**
 * What a transaction row shows beside its own fields: the trip it belongs to,
 * the series that produced it, and its category's label and emoji. One request
 * each, shared by every row.
 */
export function useListLookups() {
  const { data: trips } = useApi<Trip[]>("/api/trips", { refreshOn: ["tracker-changed"] });
  const { data: series } = useApi<RecurringTemplate[]>("/api/recurring", {
    refreshOn: ["recurring-changed", "tracker-changed"],
  });
  const { categories } = useCategories();

  return useMemo(() => {
    const tripByTransaction = new Map<Id, Trip>();
    for (const trip of trips ?? []) {
      for (const id of trip.transactionIds) tripByTransaction.set(id, trip);
    }
    const seriesById = new Map((series ?? []).map((s) => [s.id, s]));
    const emojiByName = new Map(categories.map((c) => [c.name, c.emoji]));

    return {
      trips: trips ?? [],
      tripOf: (id: Id) => tripByTransaction.get(id) ?? null,
      seriesOf: (id: Id | null) => (id ? (seriesById.get(id) ?? null) : null),
      categoryOf: (name: string): CategoryDisplay => ({
        name,
        label: getCategoryLabel(name),
        emoji: emojiByName.get(name) || getCategoryEmoji(name),
      }),
    };
  }, [trips, series, categories]);
}

export type ListLookups = ReturnType<typeof useListLookups>;
