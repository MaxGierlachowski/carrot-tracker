import type { MouseEvent, ReactNode } from "react";

import { Amount } from "@/components/react/shared/Amount";
import { Checkbox } from "@/components/ui/checkbox";
import type { TransactionRow } from "@/hooks/useTransactions";
import { t } from "@/lib/i18n";
import { formatShortDay } from "@/lib/transactionDisplay";
import { cn } from "@/lib/utils";

import { rowName } from "./rowInfo";
import { TxLead } from "./TxLead";

/** checkbox | who | category | account | date | amount | more */
export const fullColumns =
  "grid-cols-[20px_minmax(0,2.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_72px_120px_40px]";
/** who | category | date | amount | more */
export const compactColumns = "grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_64px_110px_40px]";

interface TxRowProps {
  row: TransactionRow;
  sub: string;
  category: ReactNode;
  menu: ReactNode;
  /** Opens the edit dialog, or the transfer details. */
  onOpen: () => void;
  /** Omitted in the compact (Overview) variant, which has no checkbox or account. */
  selection?: {
    isSelected: boolean;
    onToggle: (range: boolean) => void;
  };
}

/**
 * TxRow v2: one transaction on desktop. The description is the row's button and
 * stretches over the whole row, so a click anywhere opens it; the checkbox,
 * category and menu sit above it.
 */
export function TxRow({ row, sub, category, menu, onOpen, selection }: TxRowProps) {
  const isCompact = !selection;
  const kind = row.type;
  return (
    <li
      className={cn(
        "relative grid min-h-[60px] items-center gap-4 border-b px-4 text-sm last:border-b-0 hover:bg-muted/60",
        isCompact ? compactColumns : fullColumns,
        selection?.isSelected && "bg-brand-soft hover:bg-brand-soft",
      )}
    >
      {selection && (
        <div className="relative z-10 flex items-center">
          {row.type !== "transfer" && (
            <Checkbox
              checked={selection.isSelected}
              aria-label={t("Select {rowName}", { rowName: rowName(row) })}
              className="size-[18px] rounded-[5px] border-[1.5px] border-input"
              onClick={(e: MouseEvent) => {
                e.stopPropagation();
                e.preventDefault();
                selection.onToggle(e.shiftKey);
              }}
            />
          )}
        </div>
      )}
      <div className="flex min-w-0 items-center gap-3">
        <TxLead row={row} />
        <div className="min-w-0">
          <button
            type="button"
            className="block max-w-full truncate text-left font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            onClick={onOpen}
          >
            {row.description}
          </button>
          <p className="truncate text-xs text-muted-foreground">{sub}</p>
        </div>
      </div>
      <div className="relative z-10 min-w-0 justify-self-start">{category}</div>
      {!isCompact && (
        <div className="truncate text-muted-foreground">{row.accountName ?? t("No account")}</div>
      )}
      <div className="text-muted-foreground tabular-nums">{formatShortDay(row.date)}</div>
      <div className="text-right">
        <Amount value={row.amount} kind={kind} />
      </div>
      <div className="relative z-10 flex justify-end">{menu}</div>
    </li>
  );
}
