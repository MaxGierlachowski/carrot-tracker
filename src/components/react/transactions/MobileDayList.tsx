import type { ReactNode } from "react";

import type { TransactionRow } from "@/hooks/useTransactions";
import { formatSignedCurrency } from "@/lib/format";
import { formatDayHeading, groupBy, netTotal } from "@/lib/transactionDisplay";

import { TxItem } from "./TxItem";

interface MobileDayListProps {
  rows: TransactionRow[];
  renderItem: (row: TransactionRow) => { sub: string; meta?: ReactNode; onOpen: () => void };
}

/** Below `lg`: rows grouped by day under a heading with the day's net total. */
export function MobileDayList({ rows, renderItem }: MobileDayListProps) {
  return (
    <div className="-mx-4">
      {groupBy(rows, (r) => r.date).map((group) => {
        const total = netTotal(group.rows);
        const heading = formatDayHeading(group.key);
        return (
          <section key={group.key} aria-label={heading}>
            <h3 className="flex justify-between px-4 pt-5 pb-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              <span>{heading}</span>
              {total !== null && (
                <span className="tabular-nums">{formatSignedCurrency(total, "neutral")}</span>
              )}
            </h3>
            <ul className="border-y bg-card">
              {group.rows.map((row) => (
                <TxItem key={`${row.type}-${row.id}`} row={row} {...renderItem(row)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
