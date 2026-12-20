import { format } from "date-fns";
import { ArrowUpRight, Gift, Plus, SquareSplitHorizontal, Unlink } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { countedPart } from "@/lib/budgetView";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { parseDateString } from "@/lib/format";
import type { Budget, BudgetItem, Transaction } from "@/shared/types";

interface BudgetBookingsProps {
  budget: Budget;
  transactions: Transaction[];
  items: BudgetItem[];
  onAdd: () => void;
  onRemove: (transaction: Transaction) => void;
  onCountPart: (transaction: Transaction) => void;
}

/** The bookings that count, newest first, each with the item it paid for. */
export function BudgetBookings({
  budget,
  transactions,
  items,
  onAdd,
  onRemove,
  onCountPart,
}: BudgetBookingsProps) {
  const itemOf = new Map(items.flatMap((i) => i.transactionIds.map((id) => [id, i.title])));
  return (
    <SectionCard
      title="Counted bookings"
      description="Newest first. Money you got back is taken off."
      flush
      action={
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          Add bookings
        </Button>
      }
    >
      {transactions.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          Nothing counted yet. Bookings in the chosen categories appear here on their own. Others
          can be added, and so can money you got back, like friends paying their share.
        </p>
      ) : (
        <ul>
          {transactions.map((t) => {
            const { amount, ofTotal } = countedPart(budget, t);
            return (
              <li
                key={t.id}
                className="flex min-h-16 items-center gap-3 border-b py-2 pr-2 pl-5 last:border-b-0"
              >
                {t.type === "income" ? (
                  <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
                ) : t.isHidden ? (
                  <MerchantAvatar fallbackIcon={Gift} />
                ) : (
                  <MerchantAvatar
                    name={t.merchant?.name ?? t.description}
                    logoUrl={t.merchant?.logoUrl}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.description}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {format(parseDateString(t.date), "EEE d MMM")} ·{" "}
                    {itemOf.get(t.id) ??
                      (t.type === "income"
                        ? "Money back"
                        : `${getCategoryEmoji(t.category)} ${getCategoryLabel(t.category)}`)}
                  </p>
                </div>
                <div className="flex flex-col items-end">
                  <Amount value={amount} kind={t.type} />
                  {ofTotal && <span className="text-xs text-muted-foreground">{ofTotal}</span>}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Count only part of ${t.description}`}
                  onClick={() => onCountPart(t)}
                >
                  <SquareSplitHorizontal className="text-muted-foreground" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Take ${t.description} out of this budget`}
                  onClick={() => onRemove(t)}
                >
                  <Unlink className="text-muted-foreground" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
