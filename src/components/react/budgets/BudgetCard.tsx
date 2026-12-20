import { formatBudgetSpan } from "@/lib/budgets";
import { budgetIcon, isPastBudget, leftLabel, ruleLabel, spentLabel } from "@/lib/budgetView";
import { cn } from "@/lib/utils";
import type { BudgetSummary } from "@/shared/types";

import { BudgetMeter } from "./BudgetMeter";

interface BudgetCardProps {
  summary: BudgetSummary;
}

/** A budget in the grid: icon, period, what counts and how much is used. Links to the budget. */
export function BudgetCard({ summary }: BudgetCardProps) {
  const { budget, status } = summary;
  const isPast = isPastBudget(status);
  return (
    <a
      href={`/dashboard/budgets/${budget.id}`}
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground transition-colors outline-none hover:border-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        isPast && "opacity-75",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-[22px]"
        >
          {budgetIcon(budget)}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{budget.title}</h2>
          <p className="truncate text-sm text-muted-foreground">
            {formatBudgetSpan(budget, status)}
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{ruleLabel(budget)}</p>
      <BudgetMeter
        className="mt-auto border-t pt-3"
        status={status}
        spentLabel={spentLabel(budget, status)}
        leftLabel={leftLabel(status)}
      />
    </a>
  );
}
