import {
  ArrowLeftRight,
  ArrowUpRight,
  ListPlus,
  MoreHorizontal,
  Pencil,
  Plane,
  Repeat,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { TransactionRow } from "@/hooks/useTransactions";

import { rowName } from "./rowInfo";

export type RowAction =
  "edit" | "transfer" | "convert" | "assignSeries" | "changeType" | "assignTrip" | "delete";

interface RowMenuProps {
  row: TransactionRow;
  onAction: (action: RowAction) => void;
}

const itemClass = "h-9 gap-2.5 px-2.5 [&_svg]:text-muted-foreground";

/** The ⋯ menu of a row: everything one can do to one transaction. */
export function RowMenu({ row, onAction }: RowMenuProps) {
  const isTransfer = row.type === "transfer";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${rowName(row)}`}
          className="text-muted-foreground hover:text-foreground"
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal strokeWidth={2.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[236px] rounded-lg p-1 shadow-[0_12px_32px_rgb(0_0_0/.14)]"
        onClick={(e) => e.stopPropagation()}
      >
        {isTransfer ? (
          <DropdownMenuItem className={itemClass} onSelect={() => onAction("transfer")}>
            <ArrowLeftRight />
            Show transfer details
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem className={itemClass} onSelect={() => onAction("edit")}>
              <Pencil />
              Edit
            </DropdownMenuItem>
            {!row.recurringId && (
              <DropdownMenuItem className={itemClass} onSelect={() => onAction("convert")}>
                <Repeat />
                Convert to recurring
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className={itemClass} onSelect={() => onAction("assignSeries")}>
              <ListPlus />
              {row.recurringId ? "Move to another series" : "Add to existing series"}
            </DropdownMenuItem>
            <DropdownMenuItem className={itemClass} onSelect={() => onAction("changeType")}>
              <ArrowUpRight />
              Change to {row.type === "expense" ? "income" : "expense"}
            </DropdownMenuItem>
            <DropdownMenuItem className={itemClass} onSelect={() => onAction("assignTrip")}>
              <Plane />
              Assign to trip
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className={`${itemClass} text-expense focus:text-expense [&_svg]:text-expense`}
              onSelect={() => onAction("delete")}
            >
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
