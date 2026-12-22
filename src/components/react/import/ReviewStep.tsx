import { AlertTriangle, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCategories } from "@/hooks/useCategories";
import { type Message, msg, t, tn } from "@/lib/i18n";
import type { ParseError } from "@/lib/parsers/types";
import { countByResult, type ReviewRow, type RowResult } from "@/lib/statementImport";
import { cn } from "@/lib/utils";
import type { AiStatus } from "@/shared/types";

import { ReviewTable } from "./ReviewTable";

type Filter = "all" | RowResult;

interface ReviewStepProps {
  rows: ReviewRow[];
  selected: Set<string>;
  onSelectedChange: (next: Set<string>) => void;
  onCategoryChange: (key: string, category: string) => void;
  errors: ParseError[];
  aiStatus?: AiStatus;
  isSaving: boolean;
  saveError: string | null;
  onBack: () => void;
  onImport: () => void;
}

const filters: {
  value: Filter;
  label: Message;
  badge: React.ComponentProps<typeof Badge>["variant"];
}[] = [
  { value: "all", label: msg("All"), badge: "neutral" },
  { value: "new", label: msg("New"), badge: "income" },
  { value: "match", label: msg("Matches existing"), badge: "neutral" },
  { value: "series", label: msg("Series matches"), badge: "ai" },
  { value: "duplicate", label: msg("Duplicates, skipped"), badge: "outline" },
];

/** Step 3: every row with what importing it will do; untick what to leave out. */
export function ReviewStep({
  rows,
  selected,
  onSelectedChange,
  onCategoryChange,
  errors,
  aiStatus,
  isSaving,
  saveError,
  onBack,
  onImport,
}: ReviewStepProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const { categories } = useCategories();
  const counts = useMemo(() => countByResult(rows), [rows]);
  const shown = filter === "all" ? rows : rows.filter((r) => r.result === filter);

  const chosen = rows.filter((r) => selected.has(r.key));
  const chosenCounts = countByResult(chosen);
  const isAiDown = aiStatus === "failed" || aiStatus === "partial";

  const toggle = (key: string) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectedChange(next);
  };
  const toggleShown = (checked: boolean) => {
    const next = new Set(selected);
    for (const row of shown) {
      if (checked) next.add(row.key);
      else next.delete(row.key);
    }
    onSelectedChange(next);
  };

  return (
    <>
      {isAiDown && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl bg-ai-soft py-3 pr-4 pl-4 text-sm"
        >
          <Sparkles aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-ai" />
          <p>
            <span className="font-semibold">
              {aiStatus === "failed"
                ? t("AI categorization is unavailable right now.")
                : t("AI categorized only some rows.")}
            </span>{" "}
            <span className="text-muted-foreground">
              {t(
                "The others got a category from your rules and keywords. Rows marked “check” are worth a look.",
              )}
            </span>
          </p>
        </div>
      )}
      {errors.length > 0 && (
        <details className="rounded-xl bg-warning-surface px-4 py-3 text-sm">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold text-warning">
            <AlertTriangle aria-hidden="true" className="size-4" />
            {tn(
              "{count} row could not be read and will be left out",
              "{count} rows could not be read and will be left out",
              errors.length,
            )}
          </summary>
          <ul className="mt-2 list-inside list-disc text-foreground">
            {errors.slice(0, 10).map((e, i) => (
              <li key={i}>
                {e.row > 0 ? `${t("Row {row}", { row: e.row })}: ` : ""}
                {e.message}
              </li>
            ))}
          </ul>
        </details>
      )}

      <section
        aria-label={t("Rows to import")}
        className="overflow-hidden rounded-xl border bg-card"
      >
        <div
          role="group"
          aria-label={t("Show rows")}
          className="flex gap-1.5 overflow-x-auto border-b bg-muted p-2"
        >
          {filters.map((f) => {
            const count = f.value === "all" ? rows.length : counts[f.value];
            const isActive = filter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:h-9",
                  isActive && "bg-card text-foreground shadow-[0_0_0_1px_var(--border)]",
                )}
              >
                {t(f.label)}
                {f.value === "all" ? (
                  <span className="tabular-nums">{count}</span>
                ) : (
                  <Badge variant={f.badge}>{count}</Badge>
                )}
              </button>
            );
          })}
        </div>
        {shown.length ? (
          <ReviewTable
            rows={shown}
            selected={selected}
            categories={categories}
            onToggle={toggle}
            onToggleAll={toggleShown}
            onCategoryChange={onCategoryChange}
          />
        ) : (
          <EmptyState
            title={t("Nothing here")}
            description={t("No row of this file falls in this group.")}
          />
        )}
      </section>

      <div className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3.5 text-sm sm:flex-row sm:items-center">
        <p className="flex-1" aria-live="polite">
          <span className="font-semibold">
            {tn(
              "{chosen} of {count} row selected.",
              "{chosen} of {count} rows selected.",
              rows.length,
              { chosen: chosen.length },
            )}
          </span>{" "}
          <span className="text-muted-foreground">
            {t("{new} new, {match} update existing bookings, {series} join a series.", {
              new: chosenCounts.new,
              match: chosenCounts.match + chosenCounts.duplicate,
              series: chosenCounts.series,
            })}
          </span>
        </p>
        {saveError && (
          <p role="alert" className="font-medium text-destructive">
            {saveError}
          </p>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onBack} disabled={isSaving} className="max-sm:flex-1">
            {t("Back")}
          </Button>
          <Button
            onClick={onImport}
            disabled={isSaving || chosen.length === 0}
            className="max-sm:flex-1"
          >
            {isSaving
              ? t("Importing…")
              : tn("Import {count} row", "Import {count} rows", chosen.length)}
          </Button>
        </div>
      </div>
    </>
  );
}
