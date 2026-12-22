import { Fragment, type ReactNode } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import type { TransactionRow } from "@/hooks/useTransactions";
import { formatSignedCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import { formatMonthHeading, groupBy } from "@/lib/transactionDisplay";
import { cn } from "@/lib/utils";
import type { MonthTotals } from "@/shared/types";

import { TxRow } from "./TxRow";

interface DesktopTableProps {
  rows: TransactionRow[];
  renderRow: (row: TransactionRow) => {
    sub: string;
    category: ReactNode;
    menu: ReactNode;
    onOpen: () => void;
  };
  /** Full variant only: month headers with totals, and checkboxes. */
  monthTotals?: Record<string, MonthTotals>;
  selection?: {
    isSelected: (id: string) => boolean;
    toggle: (id: string, range: boolean) => void;
    isAllSelected: boolean;
    toggleAll: () => void;
  };
}

/** The desktop list: rows grouped under month headers, or plain in the compact variant. */
export function DesktopTable({ rows, renderRow, monthTotals, selection }: DesktopTableProps) {
  const row = (r: TransactionRow) => (
    <TxRow
      key={`${r.type}-${r.id}`}
      row={r}
      {...renderRow(r)}
      selection={
        selection && {
          isSelected: selection.isSelected(r.id),
          onToggle: (range) => selection.toggle(r.id, range),
        }
      }
    />
  );

  if (!monthTotals) return <ul>{rows.map(row)}</ul>;

  return (
    <div>
      {groupBy(rows, (r) => r.date.slice(0, 7)).map((group, index) => {
        const totals = monthTotals[group.key];
        return (
          <Fragment key={group.key}>
            <div
              className={cn(
                "flex items-center gap-4 border-b bg-muted px-4 py-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase",
                index > 0 && "border-t",
              )}
            >
              {selection && index === 0 && (
                <Checkbox
                  checked={selection.isAllSelected}
                  onCheckedChange={selection.toggleAll}
                  aria-label={t("Select all on this page")}
                  className="size-[18px] rounded-[5px] border-[1.5px] border-input bg-card"
                />
              )}
              <h3 className={index === 0 || !selection ? "" : "pl-[34px]"}>
                {formatMonthHeading(group.key)}
              </h3>
              {totals && (
                <p className="ml-auto tabular-nums">
                  {t("Out {spent} · In {income}", {
                    spent: formatSignedCurrency(totals.expenses, "expense"),
                    income: formatSignedCurrency(totals.income, "income"),
                  })}
                </p>
              )}
            </div>
            <ul aria-label={formatMonthHeading(group.key)}>{group.rows.map(row)}</ul>
          </Fragment>
        );
      })}
    </div>
  );
}
