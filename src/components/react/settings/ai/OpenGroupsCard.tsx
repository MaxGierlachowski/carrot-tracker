import { Layers } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApi } from "@/hooks/useApi";
import { useCategories } from "@/hooks/useCategories";
import { api, errorMessage } from "@/lib/api-client";
import { emit, onAppEvent } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import type { OpenGroup } from "@/shared/types";

/** The bulk route takes at most this many ids per call. */
const BULK_LIMIT = 500;

interface OpenGroupRowProps {
  group: OpenGroup;
  onFiled: (group: OpenGroup) => void;
}

function OpenGroupRow({ group, onFiled }: OpenGroupRowProps) {
  const { categories } = useCategories(group.type);
  const [category, setCategory] = useState(group.category === "other" ? "" : group.category);
  const [isSaving, setIsSaving] = useState(false);

  const file = async () => {
    setIsSaving(true);
    try {
      for (let i = 0; i < group.ids.length; i += BULK_LIMIT) {
        await api.post("/api/transactions/bulk", {
          action: "setCategory",
          ids: group.ids.slice(i, i + BULK_LIMIT),
          value: category,
        });
      }
      toast.success(`${group.count} bookings filed under ${category}`);
      onFiled(group);
    } catch (err) {
      toast.error(errorMessage(err, "The group could not be filed."));
    } finally {
      setIsSaving(false);
    }
  };

  const selectId = `open-group-${group.type}-${group.key}`;
  return (
    <li className="flex flex-col gap-2 border-t px-5 py-3 text-sm sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {group.name}{" "}
          <span className="font-normal text-muted-foreground">
            · {group.count} {group.count === 1 ? "booking" : "bookings"} ·{" "}
            {formatCurrency(group.total)}
          </span>
        </p>
        <p className="truncate text-xs text-muted-foreground">{group.samples.join(" · ")}</p>
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor={selectId} className="sr-only">
          Category for {group.name}
        </label>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger id={selectId} size="sm" className="w-40">
            <SelectValue placeholder="Pick a category" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((c) => (
              <SelectItem key={c.name} value={c.name}>
                <span aria-hidden="true">{c.emoji}</span> {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={file} disabled={!category || isSaving}>
          {isSaving ? "Saving…" : "Apply"}
        </Button>
      </div>
    </li>
  );
}

/**
 * Bookings the AI filed under "other" or was unsure about, grouped by similar
 * merchant. Filing a group confirms its bookings and teaches a rule, so the
 * merchant is categorized right from then on.
 */
export function OpenGroupsCard() {
  const { data, error, isLoading, refetch, setData } = useApi<OpenGroup[]>("/api/ai/open-groups");
  const groups = data ?? [];

  useEffect(() => onAppEvent(["transactions-changed"], refetch), [refetch]);

  const onFiled = (filed: OpenGroup) => {
    setData((prev) => (prev ?? []).filter((g) => !(g.key === filed.key && g.type === filed.type)));
    emit("transactions-changed");
  };

  return (
    <SectionCard
      flush
      title="Sort out open bookings"
      description="Bookings in Other or marked for review, grouped by similar merchant. Pick a category once per group."
      contentClassName="[&>ul>li:first-child]:border-t-0"
    >
      {isLoading ? (
        <LoadingSkeleton count={3} label="Loading open bookings" />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} className="m-4" />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={Layers}
          iconKind="ai"
          title="Nothing left to sort out"
          description="Every booking has a category you or the AI are sure about."
        />
      ) : (
        <ul>
          {groups.map((group) => (
            <OpenGroupRow key={`${group.type}:${group.key}`} group={group} onFiled={onFiled} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
