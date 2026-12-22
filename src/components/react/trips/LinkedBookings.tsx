import { ArrowUpRight, Plus, Unlink } from "lucide-react";

import { Amount } from "@/components/react/shared/Amount";
import { MerchantAvatar } from "@/components/react/shared/MerchantAvatar";
import { SectionCard } from "@/components/react/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { getCategoryEmoji, getCategoryLabel } from "@/lib/categories";
import { formatPattern, parseDateString } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { Transaction } from "@/shared/types";

interface LinkedBookingsProps {
  transactions: Transaction[];
  onAdd: () => void;
  onRemove: (transaction: Transaction) => void;
}

/** The bookings on the trip, oldest first, each removable. */
export function LinkedBookings({ transactions, onAdd, onRemove }: LinkedBookingsProps) {
  const rows = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  const expenses = rows.filter((tx) => tx.type === "expense").length;

  return (
    <SectionCard
      title={t("Linked bookings")}
      description={t("Expenses {expenses} · Income {count}", {
        expenses,
        count: rows.length - expenses,
      })}
      flush
      action={
        <Button variant="outline" size="sm" onClick={onAdd}>
          <Plus />
          {t("Add bookings")}
        </Button>
      }
    >
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted-foreground">
          {t("Nothing linked yet. Add the bookings of this trip to see what it cost.")}
        </p>
      ) : (
        <ul>
          {rows.map((tx) => (
            <li
              key={tx.id}
              className="flex min-h-16 items-center gap-3 border-b py-2 pr-2 pl-5 last:border-b-0"
            >
              {tx.type === "income" ? (
                <MerchantAvatar fallbackIcon={ArrowUpRight} fallbackKind="income" />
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
                  {tx.type === "income"
                    ? t("Income")
                    : `${getCategoryEmoji(tx.category)} ${getCategoryLabel(tx.category)}`}
                </p>
              </div>
              <Amount value={tx.amount} kind={tx.type} />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("Remove {description} from this trip", {
                  description: tx.description,
                })}
                onClick={() => onRemove(tx)}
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
