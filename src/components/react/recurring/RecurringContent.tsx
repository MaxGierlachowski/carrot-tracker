import { Plus, Repeat } from "lucide-react";
import { useMemo, useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { useAccounts } from "@/hooks/useAccounts";
import { useCategories } from "@/hooks/useCategories";
import { useRecurringSeries, useUpcomingPayments } from "@/hooks/useRecurring";
import { getCategoryLabel } from "@/lib/categories";
import { toDateString } from "@/lib/format";
import { draftFromSeries, emptyDraft, type SeriesDraft } from "@/lib/recurring/draft";
import { isSeriesActive } from "@/lib/recurring/summary";
import type { RecurringTemplate } from "@/shared/types";

import { EndSeriesDialog } from "./EndSeriesDialog";
import { RecurringKpis } from "./RecurringKpis";
import { SeriesFormDialog } from "./SeriesFormDialog";
import { type SeriesContext, SeriesGroup } from "./SeriesGroup";
import { SeriesToolbar, type StatusFilter } from "./SeriesToolbar";
import { SuggestionsBanner } from "./SuggestionsBanner";
import { UpcomingPayments } from "./UpcomingPayments";

/** The Recurring page: totals, suggestions, the series by direction, what is due next. */
export default function RecurringContent() {
  const { series, isLoading, error, refetch } = useRecurringSeries();
  const { upcoming } = useUpcomingPayments(30);
  const { accounts } = useAccounts();
  const { categories } = useCategories();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [draft, setDraft] = useState<SeriesDraft | null>(null);
  const [ending, setEnding] = useState<RecurringTemplate | null>(null);

  const today = toDateString(new Date());

  const context: SeriesContext = useMemo(
    () => ({
      today,
      accountName: (id) => accounts.find((a) => a.id === id)?.name ?? null,
      categoryEmoji: (name) => categories.find((c) => c.name === name)?.emoji ?? null,
      merchantOf: (id) => upcoming.find((u) => u.seriesId === id)?.merchant ?? null,
      onEdit: (s) => setDraft(draftFromSeries(s)),
      onEnd: setEnding,
    }),
    [today, accounts, categories, upcoming],
  );

  const visible = series.filter((s) => {
    const isActive = isSeriesActive(s, today);
    if (status === "active" && !isActive) return false;
    if (status === "ended" && isActive) return false;
    const q = query.trim().toLowerCase();
    return (
      !q ||
      s.description.toLowerCase().includes(q) ||
      getCategoryLabel(s.category).toLowerCase().includes(q)
    );
  });
  const expenses = visible.filter((s) => s.type === "expense");
  const incomes = visible.filter((s) => s.type === "income");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Recurring"
        description="Subscriptions, rent and salary. Future bookings are created automatically."
        actions={
          <Button onClick={() => setDraft(emptyDraft())}>
            <Plus />
            New series
          </Button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingSkeleton variant="cards" count={3} label="Loading series" />
      ) : (
        <>
          <RecurringKpis series={series} upcoming={upcoming} today={today} />
          <SuggestionsBanner />
          <SeriesToolbar
            query={query}
            onQueryChange={setQuery}
            status={status}
            onStatusChange={setStatus}
          />
          {visible.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                icon={Repeat}
                title={series.length ? "No series match" : "No recurring series yet"}
                description={
                  series.length
                    ? "Try another search or filter."
                    : "Add rent, subscriptions or salary once and every booking follows on its own."
                }
                action={
                  !series.length && (
                    <Button onClick={() => setDraft(emptyDraft())}>
                      <Plus />
                      New series
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <section
              aria-label="Series"
              className="overflow-hidden rounded-xl border bg-card text-card-foreground"
            >
              {expenses.length > 0 && (
                <SeriesGroup title="Expenses" type="expense" series={expenses} context={context} />
              )}
              {incomes.length > 0 && (
                <SeriesGroup title="Income" type="income" series={incomes} context={context} />
              )}
            </section>
          )}
          <UpcomingPayments upcoming={upcoming} />
        </>
      )}
      <SeriesFormDialog
        draft={draft}
        onOpenChange={(open) => !open && setDraft(null)}
        accounts={accounts}
      />
      <EndSeriesDialog series={ending} today={today} onOpenChange={() => setEnding(null)} />
    </div>
  );
}
