import { PiggyBank, Plus } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useBudgets } from "@/hooks/useBudgets";
import { type BudgetFilter, groupBudgets } from "@/lib/budgetView";
import { t } from "@/lib/i18n";

import { BudgetCard } from "./BudgetCard";
import { BudgetFormDialog } from "./BudgetFormDialog";
import { NewBudgetCard } from "./NewBudgetCard";

/** The budgets grid with its All / Active / Past filter. */
export default function BudgetsContent() {
  const { budgets, isLoading, error, refetch } = useBudgets();
  const [filter, setFilter] = useState<BudgetFilter>("all");
  const [isCreating, setIsCreating] = useState(false);

  const { all: sorted, active, past } = groupBudgets(budgets);
  const shown = filter === "active" ? active : filter === "past" ? past : sorted;

  const newButton = (
    <Button onClick={() => setIsCreating(true)}>
      <Plus />
      {t("New budget")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("Budgets")}
        description={t(
          "Set a limit for a goal or a season and see how much is left before you buy.",
        )}
        actions={newButton}
      />
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingSkeleton variant="cards" count={3} label={t("Loading budgets")} />
      ) : budgets.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={PiggyBank}
            title={t("No budgets yet")}
            description={t(
              "Set a limit, for example 500 € for Christmas gifts, and see what is left after every purchase.",
            )}
            action={newButton}
          />
        </div>
      ) : (
        <>
          <ToggleGroup
            type="single"
            aria-label={t("Show budgets")}
            value={filter}
            onValueChange={(value) => value && setFilter(value as BudgetFilter)}
            className="max-sm:w-full"
          >
            <ToggleGroupItem value="all">
              {t("All {count}", { count: sorted.length })}
            </ToggleGroupItem>
            <ToggleGroupItem value="active">
              {t("Active {count}", { count: active.length })}
            </ToggleGroupItem>
            <ToggleGroupItem value="past">
              {t("Past {count}", { count: past.length })}
            </ToggleGroupItem>
          </ToggleGroup>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((summary) => (
              <BudgetCard key={summary.budget.id} summary={summary} />
            ))}
            <NewBudgetCard onClick={() => setIsCreating(true)} />
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span aria-hidden="true" className="h-3.5 w-0.5 rounded-sm bg-foreground/55" />
            {t(
              "The line shows where you would be today if the budget were spent evenly. Amber from 80 %, red once it is used up.",
            )}
          </p>
        </>
      )}
      <BudgetFormDialog
        open={isCreating}
        onOpenChange={setIsCreating}
        onSaved={(budget) => {
          window.location.href = `/dashboard/budgets/${budget.id}`;
        }}
      />
    </div>
  );
}
