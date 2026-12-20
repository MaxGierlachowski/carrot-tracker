import { format } from "date-fns";
import { ArrowUpRight, Gift, Plus, Unlink } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { parseDateString } from "@/lib/format";
import type { BudgetItem, Transaction } from "@/shared/types";

interface BudgetBookingsProps {
  transactions: Transaction[];
  items: BudgetItem[];
  onAdd: () => void;
  onRemove: (transaction: Transaction) => void;
}

/** The bookings that count, newest first, each with the gift it paid for. */
export function BudgetBookings({ transactions, items, onAdd, onRemove }: BudgetBookingsProps) {
  const itemOf = new Map(items.flatMap((i) => i.transactionIds.map((id) => [id, i.title])));
  return (
    <SectionCard
      title="Counted bookings"
      description="Newest first"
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
          Nothing counted yet. Bookings in the chosen categories appear here on their own, others
          can be added.
        </p>
      ) : (
        <ul>
          {transactions.map((t) => (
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
                      ? "Refund"
                      : `${getCategoryEmoji(t.category)} ${getCategoryLabel(t.category)}`)}
                </p>
              </div>
              <Amount value={t.amount} kind={t.type} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Take ${t.description} out of this budget`}
                onClick={() => onRemove(t)}
              >
                <Unlink className="text-muted-foreground" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
