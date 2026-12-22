import { Search } from "lucide-react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { t } from "@/lib/i18n";

export type StatusFilter = "active" | "ended" | "all";

interface SeriesToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  status: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
}

/** Search by name and the Active / Ended / All switch. */
export function SeriesToolbar({
  query,
  onQueryChange,
  status,
  onStatusChange,
}: SeriesToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <Field id="series-search" label={t("Search series")} className="flex-1">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="series-search"
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={t("Search by name, e.g. Netflix")}
            className="pl-9"
          />
        </div>
      </Field>
      <ToggleGroup
        type="single"
        aria-label={t("Show series")}
        value={status}
        onValueChange={(value) => value && onStatusChange(value as StatusFilter)}
        className="w-full sm:w-fit"
      >
        <ToggleGroupItem value="active">{t("Active")}</ToggleGroupItem>
        <ToggleGroupItem value="ended">{t("Ended")}</ToggleGroupItem>
        <ToggleGroupItem value="all">{t("All")}</ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}
