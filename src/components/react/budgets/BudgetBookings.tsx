import { ArrowUpRight, Gift, Plus, SquareSplitHorizontal, Unlink } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { countedPart } from "@/lib/budgetView";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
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
      title={t("Counted bookings")}
      description={t("Newest first. Money you got back is taken off.")}
      flush
      action={
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          {t("Add bookings")}
        </Button>
      }
    >
      {transactions.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          {t(
            "Nothing counted yet. Bookings in the chosen categories appear here on their own. Others can be added, and so can money you got back, like friends paying their share.",
          )}
        </p>
      ) : (
        <ul>
          {transactions.map((tx) => {
            const { amount, ofTotal } = countedPart(budget, tx);
            return (
              <li
                key={tx.id}
                className="flex min-h-16 items-center gap-3 border-b py-2 pr-2 pl-5 last:border-b-0"
              >
                {tx.type === "income" ? (
                  <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
                ) : tx.isHidden ? (
                  <MerchantAvatar fallbackIcon={Gift} />
                ) : (
                  <MerchantAvatar
                    name={tx.merchant?.name ?? tx.description}
                    logoUrl={tx.merchant?.logoUrl}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{tx.description}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {formatPattern(parseDateString(tx.date), "EEE d MMM")} ·{" "}
                    {itemOf.get(tx.id) ??
                      (tx.type === "income"
                        ? t("Money back")
                        : `${getCategoryEmoji(tx.category)} ${getCategoryLabel(tx.category)}`)}
                  </p>
                </div>
                <div className="flex flex-col items-end">
                  <Amount value={amount} kind={tx.type} />
                  {ofTotal && <span className="text-xs text-muted-foreground">{ofTotal}</span>}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("Count only part of {description}", {
                    description: tx.description,
                  })}
                  onClick={() => onCountPart(tx)}
                >
                  <SquareSplitHorizontal className="text-muted-foreground" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("Take {description} out of this budget", {
                    description: tx.description,
                  })}
                  onClick={() => onRemove(tx)}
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
