import { PiggyBank, Plus } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { PageHeader } from "@/components/react/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useBudgets } from "@/hooks/useBudgets";

import { BudgetCard } from "./BudgetCard";
import { BudgetFormDialog } from "./BudgetFormDialog";
import { NewBudgetCard } from "./NewBudgetCard";

type BudgetFilter = "all" | "active" | "past";

/** The budgets grid with its All / Active / Past filter. */
export default function BudgetsContent() {
  const { budgets, isLoading, error, refetch } = useBudgets();
  const [filter, setFilter] = useState<BudgetFilter>("all");
  const [isCreating, setIsCreating] = useState(false);

  // Running budgets first, then the ones still to come, then the ended ones.
  const rank = (s: (typeof budgets)[number]) =>
    s.status.isActive ? 0 : s.status.daysLeft > 0 ? 1 : 2;
  const sorted = [...budgets].sort((a, b) => rank(a) - rank(b));
  const active = sorted.filter((s) => rank(s) < 2);
  const past = sorted.filter((s) => rank(s) === 2);
  const shown = filter === "active" ? active : filter === "past" ? past : sorted;

  const newButton = (
    <Button onClick={() => setIsCreating(true)}>
      <Plus />
      New budget
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Budgets"
        description="Set a limit for a goal or a season and see how much is left before you buy."
        actions={newButton}
      />
      {error ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <LoadingSkeleton variant="cards" count={3} label="Loading budgets" />
      ) : budgets.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={PiggyBank}
            title="No budgets yet"
            description="Set a limit, for example 500 € for Christmas gifts, and see what is left after every purchase."
            action={newButton}
          />
        </div>
      ) : (
        <>
          <ToggleGroup
            type="single"
            aria-label="Show budgets"
            value={filter}
            onValueChange={(value) => value && setFilter(value as BudgetFilter)}
            className="max-sm:w-full"
          >
            <ToggleGroupItem value="all">All {sorted.length}</ToggleGroupItem>
            <ToggleGroupItem value="active">Active {active.length}</ToggleGroupItem>
            <ToggleGroupItem value="past">Past {past.length}</ToggleGroupItem>
          </ToggleGroup>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((summary) => (
              <BudgetCard key={summary.budget.id} summary={summary} />
            ))}
            <NewBudgetCard onClick={() => setIsCreating(true)} />
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <span aria-hidden="true" className="h-3.5 w-0.5 rounded-sm bg-foreground/55" />
            The line shows where you would be today if the budget were spent evenly. Amber from 80
            %, red once it is used up.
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
