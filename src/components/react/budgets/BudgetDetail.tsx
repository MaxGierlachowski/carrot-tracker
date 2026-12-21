import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { StatCard } from "@/components/react/shared/StatCard";
import { LinkBookingsDialog } from "@/components/react/trips/LinkBookingsDialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBudget } from "@/hooks/useBudgets";
import { useConfirm } from "@/hooks/useConfirm";
import { api, errorMessage } from "@/lib/api-client";
import { formatBudgetSpan } from "@/lib/budgets";
import {
  budgetIcon,
  budgetTotals,
  itemChoices,
  leftLabel,
  ruleLabel,
  spentLabel,
} from "@/lib/budgetView";
import { emit } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import { t, tn } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { BudgetItem, Transaction } from "@/shared/types";

import { BudgetBookings } from "./BudgetBookings";
import { BudgetFormDialog } from "./BudgetFormDialog";
import { BudgetItemDialog } from "./BudgetItemDialog";
import { BudgetMeter } from "./BudgetMeter";
import { CountPartDialog } from "./CountPartDialog";
import { ItemList } from "./ItemList";

interface BudgetDetailProps {
  budgetId: string;
}

/** One budget: how much is used, the gift list and the bookings that count. */
export function BudgetDetail({ budgetId }: BudgetDetailProps) {
  const { data, isLoading, error, refetch } = useBudget(budgetId);
  const [isEditing, setIsEditing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [openItem, setOpenItem] = useState<BudgetItem | "new" | null>(null);
  const [splitting, setSplitting] = useState<Transaction | null>(null);
  const { confirm, dialogProps } = useConfirm();

  if (isLoading && !data)
    return <LoadingSkeleton variant="cards" count={3} label={t("Loading budget")} />;
  if (error || !data) {
    return (
      <div className="flex flex-col gap-4">
        <a href="/dashboard/budgets" className="text-sm font-medium underline underline-offset-4">
          {t("All budgets")}
        </a>
        <ErrorState message={error ?? t("Budget not found")} onRetry={() => void refetch()} />
      </div>
    );
  }

  const { budget, status, items, transactions } = data;
  const { stillPlanned, openCount, freeAfterPlan, moneyBack, perDay } = budgetTotals(
    status,
    items,
    transactions,
    budget.amounts,
  );
  const editedItem = openItem === "new" || openItem === null ? undefined : openItem;

  const remove = async (tx: Transaction) => {
    const ok = await confirm({
      title: t("Take {description} out of the budget?", { description: tx.description }),
      description: t(
        "The booking itself is kept. It no longer counts here, even if its category matches.",
      ),
      confirmLabel: t("Take out"),
    });
    if (!ok) return;
    try {
      await api.delete(`/api/budgets/${budget.id}/transactions`, { transactionIds: [tx.id] });
      emit("transactions-changed");
      toast.success(t("Taken out of the budget"));
    } catch (err) {
      toast.error(errorMessage(err, t("Could not take that out of the budget")));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="-mx-4 -mt-1 flex flex-col gap-5 border-b bg-brand-soft px-4 py-5 lg:-mx-10 lg:-mt-8 lg:rounded-t-xl lg:px-10 lg:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href="/dashboard/budgets"
            className="inline-flex h-10 w-fit items-center gap-1.5 rounded-md bg-card px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("All budgets")}
          </a>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsEditing(true)}>
              <Pencil />
              {t("Edit budget")}
            </Button>
            <Button onClick={() => setIsLinking(true)}>
              <Plus />
              {t("Add to budget")}
            </Button>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-card text-[28px]"
          >
            {budgetIcon(budget)}
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl leading-[1.15] font-semibold tracking-[-0.02em]">
              {budget.title}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatBudgetSpan(budget, status)} · {ruleLabel(budget)}
            </p>
          </div>
        </div>
        <BudgetMeter
          size="lg"
          status={status}
          spentLabel={spentLabel(budget, status, true)}
          leftLabel={`${leftLabel(status, true)}${
            perDay !== null && perDay > 0
              ? ` · ${t("{amount} per day", { amount: formatCurrency(perDay) })}`
              : ""
          }`}
        />
      </header>

      <section aria-label={t("Totals")} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label={t("Budget")} value={budget.amount} kind="neutral" signed={false} />
        <StatCard
          label={t("Spent")}
          value={status.spent}
          kind="expense"
          caption={tn("{count} booking", "{count} bookings", status.count)}
        />
        {budget.itemsEnabled ? (
          <>
            <StatCard
              label={t("Still planned")}
              value={stillPlanned}
              kind="neutral"
              signed={false}
              caption={
                items.length
                  ? tn("{count} item not bought yet", "{count} items not bought yet", openCount)
                  : t("No items yet")
              }
            />
            <StatCard
              label={t("Free after plan")}
              value={Math.abs(freeAfterPlan)}
              kind={freeAfterPlan < 0 ? "expense" : "income"}
              caption={
                freeAfterPlan < 0
                  ? t("Over, once the plan is bought")
                  : t("Left minus still planned")
              }
            />
          </>
        ) : (
          <>
            <StatCard
              label={t("Money back")}
              value={moneyBack}
              kind="income"
              caption={t("Taken off what was spent")}
            />
            <StatCard
              label={status.left < 0 ? t("Over") : t("Left")}
              value={Math.abs(status.left)}
              kind={status.left < 0 ? "expense" : "income"}
              caption={
                perDay !== null && perDay > 0
                  ? t("{amount} per day", { amount: formatCurrency(perDay) })
                  : " "
              }
            />
          </>
        )}
      </section>

      <div
        className={cn("grid items-start gap-5", budget.itemsEnabled && "lg:grid-cols-[1.25fr_1fr]")}
      >
        {budget.itemsEnabled && (
          <ItemList
            budget={budget}
            items={items}
            transactions={transactions}
            status={status}
            onAdd={() => setOpenItem("new")}
            onOpen={setOpenItem}
          />
        )}
        <BudgetBookings
          budget={budget}
          transactions={transactions}
          items={items}
          onAdd={() => setIsLinking(true)}
          onRemove={remove}
          onCountPart={setSplitting}
        />
      </div>

      <CountPartDialog
        budget={budget}
        transaction={splitting}
        onOpenChange={(open) => !open && setSplitting(null)}
      />

      <BudgetFormDialog
        open={isEditing}
        onOpenChange={setIsEditing}
        budget={budget}
        onSaved={() => void refetch()}
        onDeleted={() => {
          window.location.href = "/dashboard/budgets";
        }}
      />
      <LinkBookingsDialog
        open={isLinking}
        onOpenChange={setIsLinking}
        endpoint={`/api/budgets/${budget.id}/transactions`}
        trip={{
          id: budget.id,
          title: budget.title,
          startDate: status.windowStart,
          endDate: status.windowEnd,
          transactionIds: transactions.map((tx) => tx.id),
        }}
      />
      <BudgetItemDialog
        open={openItem !== null}
        onOpenChange={(open) => !open && setOpenItem(null)}
        budgetId={budget.id}
        item={editedItem}
        choices={itemChoices(items, transactions, editedItem)}
      />
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
