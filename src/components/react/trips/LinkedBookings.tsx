import { format } from "date-fns";
import { ArrowUpRight, Plus, Unlink } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { parseDateString } from "@/lib/format";
import type { Transaction } from "@/shared/types";

interface LinkedBookingsProps {
  transactions: Transaction[];
  onAdd: () => void;
  onRemove: (transaction: Transaction) => void;
}

/** The bookings on the trip, oldest first, each removable. */
export function LinkedBookings({ transactions, onAdd, onRemove }: LinkedBookingsProps) {
  const rows = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const expenses = rows.filter((t) => t.type === "expense").length;

  return (
    <SectionCard
      title="Linked bookings"
      description={`Expenses ${expenses} · Income ${rows.length - expenses}`}
      flush
      action={
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          Add bookings
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          Nothing linked yet. Add the bookings of this trip to see what it cost.
        </p>
      ) : (
        <ul>
          {rows.map((t) => (
            <li
              key={t.id}
              className="flex min-h-16 items-center gap-3 border-b py-2 pr-2 pl-5 last:border-b-0"
            >
              {t.type === "income" ? (
                <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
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
                  {t.type === "income"
                    ? "Income"
                    : `${getCategoryEmoji(t.category)} ${getCategoryLabel(t.category)}`}
                </p>
              </div>
              <Amount value={t.amount} kind={t.type} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${t.description} from this trip`}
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
