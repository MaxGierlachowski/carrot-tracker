import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { TransactionRow } from "@/hooks/useTransactions";
import { formatSignedCurrency } from "@/lib/format";
import { t } from "@/lib/i18n";
import { netTotal } from "@/lib/transactionDisplay";

import type { ValueAction } from "./BulkValueDialog";

interface BulkBarProps {
  rows: TransactionRow[];
  onValueAction: (action: ValueAction) => void;
  onDelete: () => void;
  onClear: () => void;
}

const actionClass =
  "h-9 bg-primary-foreground/15 px-3 text-primary-foreground hover:bg-primary-foreground/25 focus-visible:outline-primary-foreground";

/** The selection toolbar: how many, their signed sum, and what to do with them. */
export function BulkBar({ rows, onValueAction, onDelete, onClear }: BulkBarProps) {
  const sum = netTotal(rows);
  const label = t("{count} selected", { count: rows.length });
  return (
    <div
      role="toolbar"
      aria-label={label}
      className="flex flex-wrap items-center gap-2 rounded-lg bg-primary py-1.5 pr-1.5 pl-4 text-sm text-primary-foreground"
    >
      <p className="mr-auto" aria-live="polite">
        <span className="font-semibold">{label}</span>
        {sum !== null && (
          <span className="text-primary-foreground/75">
            {" "}
            · {formatSignedCurrency(sum, "neutral")}
          </span>
        )}
      </p>
      <Button className={actionClass} onClick={() => onValueAction("setCategory")}>
        {t("Set category")}
      </Button>
      <Button className={actionClass} onClick={() => onValueAction("setAccount")}>
        {t("Set account")}
      </Button>
      <Button className={actionClass} onClick={() => onValueAction("assignTrip")}>
        {t("Assign to trip")}
      </Button>
      <Button className={actionClass} onClick={onDelete}>
        {t("Delete")}
      </Button>
      <Button
        size="icon-sm"
        className="bg-transparent text-primary-foreground hover:bg-primary-foreground/15 focus-visible:outline-primary-foreground"
        aria-label={t("Clear selection")}
        onClick={onClear}
      >
        <X />
      </Button>
    </div>
  );
}
