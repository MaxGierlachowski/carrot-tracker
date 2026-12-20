import { format } from "date-fns";
import { Check, Plus } from "lucide-react";

import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { formatCurrency, parseDateString } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { BudgetItem, Transaction } from "@/shared/types";

interface GiftListProps {
  items: BudgetItem[];
  transactions: Transaction[];
  onAdd: () => void;
  onOpen: (item: BudgetItem) => void;
}

/** What an item cost so far: its linked bookings, refunds subtracted. */
export function itemSpent(item: BudgetItem, byId: Map<string, Transaction>): number {
  const cents = item.transactionIds.reduce((total, id) => {
    const t = byId.get(id);
    if (!t) return total;
    return total + Math.round(t.amount * 100) * (t.type === "income" ? -1 : 1);
  }, 0);
  return cents / 100;
}

function itemLine(item: BudgetItem, isDone: boolean): string {
  const status = item.note ?? (isDone ? "Bought" : "Not bought yet");
  if (!item.surpriseUntil) return status;
  const until = format(parseDateString(item.surpriseUntil), "d MMM");
  return item.isHidden ? `Revealed on ${until}` : `${status} · surprise until ${until}`;
}

export const isBought = (item: BudgetItem) => item.done || item.transactionIds.length > 0;

/** The planned purchases with what each cost, plus what was bought off the list. */
export function GiftList({ items, transactions, onAdd, onOpen }: GiftListProps) {
  const byId = new Map(transactions.map((t) => [t.id, t]));
  const onList = new Set(items.flatMap((i) => i.transactionIds));
  const offList = transactions
    .filter((t) => !onList.has(t.id))
    .reduce((total, t) => total + (t.type === "income" ? -t.amount : t.amount), 0);
  const planned = items.reduce((total, i) => total + i.plannedAmount, 0);
  const bought = items.filter(isBought).length;

  return (
    <SectionCard
      title="Gift list"
      description={
        items.length
          ? `Planned ${formatCurrency(planned)} · bought ${bought} of ${items.length}`
          : "Plan what you want to buy"
      }
      flush
      action={
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          Add item
        </Button>
      }
    >
      {items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          Add who or what you are buying for, with a planned amount. Tick items off by linking the
          booking that paid for them.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="w-12 py-2 pl-5">
                <span className="sr-only">Bought</span>
              </th>
              <th className="py-2 text-left font-normal">For</th>
              <th className="py-2 text-right font-normal">Planned</th>
              <th className="py-2 pr-5 text-right font-normal">Spent</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const spent = itemSpent(item, byId);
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
                      {isDone && <Check className="size-3" strokeWidth={3} aria-label="Bought" />}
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
                      <span className="text-xs text-muted-foreground">
                        {itemLine(item, isDone)}
                      </span>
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
                    Not on the list
                    <span className="text-xs text-muted-foreground">Other counted bookings</span>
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
