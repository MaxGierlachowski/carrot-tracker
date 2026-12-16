import DeleteRecurringDialog from "@/components/react/DeleteRecurringDialog";
import RecurringConversionModal from "@/components/react/RecurringConversionModal";
import TransferDetailDialog from "@/components/react/TransferDetailDialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ListLookups } from "@/hooks/useListLookups";
import { emit } from "@/lib/events";
import type { TransactionType } from "@/shared/types";

import { AssignSeriesDialog } from "./AssignSeriesDialog";
import { BulkValueDialog } from "./BulkValueDialog";
import { EditTransactionDialog } from "./EditTransactionDialog";
import type { TransactionActions } from "./useTransactionActions";

interface ListDialogsProps {
  actions: TransactionActions;
  lookups: ListLookups;
}

/** Renders whichever dialog the list's actions opened. */
export function ListDialogs({ actions, lookups }: ListDialogsProps) {
  const { dialog, close } = actions;
  const onOpenChange = (open: boolean) => {
    if (!open) close();
  };
  const bulkRows = dialog.kind === "bulk" ? dialog.rows : [];
  const bulkTypes = [
    ...new Set(bulkRows.map((r) => r.type).filter((t) => t !== "transfer")),
  ] as TransactionType[];

  return (
    <>
      <EditTransactionDialog
        transaction={dialog.kind === "edit" ? dialog.transaction : null}
        onOpenChange={onOpenChange}
        onDelete={(transaction) => void actions.deleteOne(transaction)}
      />
      <DeleteRecurringDialog
        open={dialog.kind === "deleteSeries"}
        onOpenChange={onOpenChange}
        itemType={dialog.kind === "deleteSeries" ? dialog.transaction.type : "expense"}
        onConfirm={async (mode) => {
          if (dialog.kind === "deleteSeries") {
            await actions.deleteSeriesBooking(dialog.transaction, mode);
          }
        }}
      />
      <RecurringConversionModal
        open={dialog.kind === "convert"}
        onOpenChange={onOpenChange}
        sourceTransaction={dialog.kind === "convert" ? dialog.transaction : null}
        onSuccess={() => {
          emit("transactions-changed");
          emit("recurring-changed");
        }}
      />
      {dialog.kind === "assignSeries" && (
        <AssignSeriesDialog transaction={dialog.transaction} onOpenChange={onOpenChange} />
      )}
      <TransferDetailDialog
        open={dialog.kind === "transfer"}
        onOpenChange={onOpenChange}
        pair={dialog.kind === "transfer" ? dialog.pair : null}
        onUnlink={() => emit("transactions-changed")}
      />
      <BulkValueDialog
        action={dialog.kind === "bulk" ? dialog.action : null}
        count={bulkRows.length}
        types={bulkTypes}
        lookups={lookups}
        onOpenChange={onOpenChange}
        onApply={(action, value) =>
          actions.runBulk(
            action,
            bulkRows.map((r) => r.id),
            value,
          )
        }
      />
      <ConfirmDialog {...actions.confirmDialogProps} />
    </>
  );
}
