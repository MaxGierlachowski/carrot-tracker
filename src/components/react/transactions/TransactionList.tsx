import { Receipt, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

import { ConfidenceChip } from "@/components/react/shared/ConfidenceChip";
import { EmptyState } from "@/components/react/shared/EmptyState";
import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { useCategoryActions } from "@/hooks/useCategoryActions";
import { useListLookups } from "@/hooks/useListLookups";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useSelection } from "@/hooks/useSelection";
import type { TransactionRow, useTransactions } from "@/hooks/useTransactions";

import { BulkBar } from "./BulkBar";
import { CategoryCell } from "./CategoryCell";
import { DesktopTable } from "./DesktopTable";
import { ListDialogs } from "./ListDialogs";
import { MobileDayList } from "./MobileDayList";
import { subLine } from "./rowInfo";
import { RowMenu } from "./RowMenu";
import { useTransactionActions } from "./useTransactionActions";

interface TransactionListProps {
  list: ReturnType<typeof useTransactions>;
  /** `full`: Transactions page, with checkboxes, accounts and month headers. */
  variant?: "full" | "compact";
  trackerId?: string;
  /** Under the rows on desktop, e.g. pagination or "View all". */
  footer?: ReactNode;
  /** Shown when the list is empty. */
  emptyTitle?: string;
  emptyDescription?: string;
}

/** Mobile meta under the amount: how sure the AI was, or that it needs a look. */
function aiMeta(row: TransactionRow): ReactNode {
  const confidence = row.ai?.confidence;
  if (row.categoryStatus === "review" && confidence == null) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-warning">
        <TriangleAlert aria-hidden="true" className="size-3" />
        Check
      </span>
    );
  }
  if (row.categorySource === "ai" && confidence != null) {
    return <ConfidenceChip confidence={confidence} />;
  }
  return undefined;
}

/**
 * A list of transactions with everything one can do to them: open, recategorize,
 * confirm, the row menu, and on the full desktop variant, multi-select with a
 * bulk action bar. Data comes from `useTransactions` in the parent, which owns
 * the filters.
 */
export function TransactionList({
  list,
  variant = "full",
  trackerId,
  footer,
  emptyTitle = "No transactions found",
  emptyDescription = "Try another period or filter, or add a transaction.",
}: TransactionListProps) {
  const isDesktop = useIsDesktop();
  const isFull = variant === "full";
  const lookups = useListLookups();
  const { categoryChanged, accept } = useCategoryActions();
  const rows = list.transactions;
  const selectableIds = rows.filter((r) => r.type !== "transfer").map((r) => r.id);
  const selection = useSelection(selectableIds);
  const actions = useTransactionActions({ onBulkDone: selection.clear });
  const selectedRows = rows.filter((r) => selection.selected.has(r.id));

  /** `🛒 Groceries · N26 Main`: on mobile the category moves into the sub line. */
  const mobileSubLine = (row: TransactionRow): string => {
    if (row.type === "transfer") return subLine(row, lookups, false);
    const category = lookups.categoryOf(row.category);
    const context = row.recurringId ? "Recurring" : row.accountName;
    return [`${category.emoji} ${category.label}`, context].filter(Boolean).join(" · ");
  };

  if (list.isLoading)
    return <LoadingSkeleton count={isFull ? 8 : 6} label="Loading transactions" />;
  if (list.error) return <ErrorState message={list.error} onRetry={() => void list.refetch()} />;

  if (rows.length === 0) {
    return <EmptyState icon={Receipt} title={emptyTitle} description={emptyDescription} />;
  }

  const dialogs = <ListDialogs actions={actions} lookups={lookups} trackerId={trackerId} />;

  if (!isDesktop) {
    return (
      <>
        <MobileDayList
          rows={rows}
          renderItem={(row) => ({
            sub: mobileSubLine(row),
            meta: aiMeta(row),
            onOpen: () => actions.openRow(row),
          })}
        />
        {dialogs}
      </>
    );
  }

  return (
    <>
      {isFull && selectedRows.length > 0 && (
        <BulkBar
          rows={selectedRows}
          onValueAction={(action) => actions.open({ kind: "bulk", action, rows: selectedRows })}
          onDelete={() => void actions.bulkDelete(selectedRows)}
          onClear={selection.clear}
        />
      )}
      <div className={isFull ? "overflow-hidden rounded-xl border bg-card" : undefined}>
        <DesktopTable
          rows={rows}
          monthTotals={isFull ? list.monthTotals : undefined}
          selection={
            isFull
              ? {
                  isSelected: (id) => selection.selected.has(id),
                  toggle: (id, range) => selection.toggle(id, { range }),
                  isAllSelected: selection.isAllSelected,
                  toggleAll: selection.toggleAll,
                }
              : undefined
          }
          renderRow={(row) => ({
            sub: subLine(row, lookups, !isFull),
            onOpen: () => actions.openRow(row),
            menu: <RowMenu row={row} onAction={(action) => actions.rowAction(row, action)} />,
            category: (
              <CategoryCell
                row={row}
                lookups={lookups}
                onChanged={(previous, next) => categoryChanged(row.id, previous, next)}
                onAccept={() => void accept([row.id])}
              />
            ),
          })}
        />
        {footer}
      </div>
      {dialogs}
    </>
  );
}
