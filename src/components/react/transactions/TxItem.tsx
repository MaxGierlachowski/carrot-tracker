import type { ReactNode } from "react";

import { Amount } from "@/components/react/shared/Amount";
import type { TransactionRow } from "@/hooks/useTransactions";

import { TxLead } from "./TxLead";

interface TxItemProps {
  row: TransactionRow;
  sub: string;
  /** Under the amount, e.g. "AI 94%". */
  meta?: ReactNode;
  onOpen: () => void;
}

/** TxItem: one transaction in a mobile list. The whole row is the tap target. */
export function TxItem({ row, sub, meta, onOpen }: TxItemProps) {
  return (
    <li className="border-b last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-muted"
      >
        <TxLead row={row} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{row.description}</span>
          <span className="block truncate text-xs text-muted-foreground">{sub}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-0.5">
          <Amount value={row.amount} kind={row.type} />
          {meta}
        </span>
      </button>
    </li>
  );
}
