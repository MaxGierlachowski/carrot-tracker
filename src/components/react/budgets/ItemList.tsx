import { Check, Plus } from "lucide-react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { budgetTotals, isBought, itemLine, itemSpent } from "@/lib/budgetView";
import { formatCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Budget, BudgetItem, BudgetStatus, Transaction } from "@/shared/types";

interface ItemListProps {
  budget: Budget;
  items: BudgetItem[];
  transactions: Transaction[];
  status: BudgetStatus;
  onAdd: () => void;
  onOpen: (item: BudgetItem) => void;
}

/** The planned purchases with what each cost, plus what was bought off the list. */
export function ItemList({ budget, items, transactions, status, onAdd, onOpen }: ItemListProps) {
  const byId = new Map(transactions.map((tx) => [tx.id, tx]));
  const { planned, bought, offList } = budgetTotals(status, items, transactions, budget.amounts);

  return (
    <SectionCard
      title={t("Items")}
      description={
        items.length
          ? t("Planned {amount} · bought {bought} of {count}", {
              amount: formatCurrency(planned),
              bought,
              count: items.length,
            })
          : t("Plan what you want to buy")
      }
      flush
      action={
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          {t("Add item")}
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          {t(
            "Add who or what you are buying for, with a planned amount. Tick items off by linking the booking that paid for them.",
          )}
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="w-12 py-2 pl-5">
                <span className="sr-only">{t("Bought")}</span>
              </th>
              <th className="py-2 text-left font-normal">{t("For")}</th>
              <th className="py-2 text-right font-normal">{t("Planned")}</th>
              <th className="py-2 pr-5 text-right font-normal">{t("Spent")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const spent = itemSpent(item, byId, budget.amounts);
              const isDone = isBought(item);
              return (
                <tr key={item.id} className="border-t">
                  <td className="py-2.5 pl-5">
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-full border-[1.5px]",
                        isDone ? "border-income bg-income text-white" : "border-input",
                      )}
                    >
                      {isDone && (
                        <Check className="size-3" strokeWidth={3} aria-label={t("Bought")} />
                      )}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpen(item)}
                      disabled={item.isHidden}
                      className="flex flex-col rounded-sm text-left outline-none hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:no-underline"
                    >
                      <span>{item.title}</span>
                      <span className="text-xs text-muted-foreground">{itemLine(item)}</span>
                    </button>
                  </td>
                  <td className="py-2.5 text-right text-muted-foreground tabular-nums">
                    {formatCurrency(item.plannedAmount)}
                  </td>
                  <td
                    className={cn(
                      "py-2.5 pr-5 text-right tabular-nums",
                      !spent && "text-muted-foreground",
                    )}
                  >
                    {formatCurrency(spent)}
                  </td>
                </tr>
              );
            })}
            {offList > 0 && (
              <tr className="border-t">
                <td />
                <td className="py-2.5">
                  <span className="flex flex-col">
                    {t("Not on the list")}
                    <span className="text-xs text-muted-foreground">
                      {t("Other counted bookings")}
                    </span>
                  </span>
                </td>
                <td className="py-2.5 text-right text-muted-foreground tabular-nums">
                  {formatCurrency(0)}
                </td>
                <td className="py-2.5 pr-5 text-right tabular-nums">{formatCurrency(offList)}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </SectionCard>
  );
}
