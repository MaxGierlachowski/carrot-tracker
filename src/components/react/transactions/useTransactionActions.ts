import { useCallback, useReducer } from "react";
import { toast } from "sonner";

import { useConfirm } from "@/hooks/useConfirm";
import type { TransactionRow } from "@/hooks/useTransactions";
import { api, errorMessage } from "@/lib/api-client";
import { bulkChange, countLabel } from "@/lib/bulk";
import { emit } from "@/lib/events";
import type { BulkAction, Id, Transaction, TransferPair } from "@/shared/types";

import type { ValueAction } from "./BulkValueDialog";
import { asTransaction } from "./rowInfo";
import type { RowAction } from "./RowMenu";

/** The one dialog the list has open, if any. */
export type ListDialog =
  | { kind: "none" }
  | { kind: "edit"; transaction: Transaction }
  | { kind: "deleteSeries"; transaction: Transaction }
  | { kind: "convert"; transaction: Transaction }
  | { kind: "assignSeries"; transaction: Transaction }
  | { kind: "transfer"; pair: TransferPair }
  | { kind: "bulk"; action: ValueAction; rows: TransactionRow[] };

type DialogEvent = { type: "open"; dialog: ListDialog } | { type: "close" };

function dialogReducer(_state: ListDialog, event: DialogEvent): ListDialog {
  return event.type === "open" ? event.dialog : { kind: "none" };
}

/**
 * Everything the list's rows, menus and selection bar can do, and which dialog
 * that leaves open. `onBulkDone` runs after a bulk action succeeds, e.g. to
 * clear the selection.
 */
export function useTransactionActions({ onBulkDone }: { onBulkDone?: () => void } = {}) {
  const [dialog, dispatch] = useReducer(dialogReducer, { kind: "none" });
  const { confirm, dialogProps } = useConfirm();
  const open = useCallback((next: ListDialog) => dispatch({ type: "open", dialog: next }), []);
  const close = useCallback(() => dispatch({ type: "close" }), []);

  const runBulk = useCallback(
    async (action: BulkAction, ids: Id[], value?: string | null) => {
      try {
        const message = await bulkChange(api, action, ids, value);
        emit("transactions-changed");
        toast.success(message);
        close();
        onBulkDone?.();
      } catch (err) {
        toast.error(errorMessage(err, "The change did not go through"));
      }
    },
    [close, onBulkDone],
  );

  const deleteOne = useCallback(
    async (transaction: Transaction) => {
      if (transaction.recurringId) {
        open({ kind: "deleteSeries", transaction });
        return;
      }
      close();
      const isConfirmed = await confirm({
        title: `Delete ${transaction.description}?`,
        description: "The transaction is removed for everyone in this tracker.",
        confirmLabel: "Delete",
        destructive: true,
      });
      if (!isConfirmed) return;
      try {
        await api.delete(`/api/transactions/${transaction.id}`);
        emit("transactions-changed");
        toast.success("Transaction deleted");
      } catch (err) {
        toast.error(errorMessage(err, "Could not delete the transaction"));
      }
    },
    [close, confirm, open],
  );

  const deleteSeriesBooking = useCallback(
    async (transaction: Transaction, mode: "single" | "future" | "all") => {
      try {
        await api.delete(`/api/transactions/${transaction.id}?mode=${mode}`);
        emit("transactions-changed");
        emit("recurring-changed");
        toast.success(mode === "single" ? "Booking deleted" : "Bookings deleted");
      } catch (err) {
        toast.error(errorMessage(err, "Could not delete the booking"));
      }
    },
    [],
  );

  const changeType = useCallback(
    async (transaction: Transaction) => {
      const next = transaction.type === "expense" ? "income" : "expense";
      const isConfirmed = await confirm({
        title: `Change to ${next}?`,
        description: `${transaction.description} becomes ${next === "income" ? "an income" : "an expense"}. Its category resets to Other, since categories belong to one direction.`,
        confirmLabel: `Change to ${next}`,
      });
      if (!isConfirmed) return;
      try {
        await api.patch(`/api/transactions/${transaction.id}`, { type: next, category: "other" });
        emit("transactions-changed");
        toast.success(`Changed to ${next}`);
      } catch (err) {
        toast.error(errorMessage(err, "Could not change the type"));
      }
    },
    [confirm],
  );

  /** A row was clicked: edit it, or show a transfer's two legs. */
  const openRow = useCallback(
    (row: TransactionRow) => {
      if (row.transferPair) open({ kind: "transfer", pair: row.transferPair });
      const transaction = asTransaction(row);
      if (transaction) open({ kind: "edit", transaction });
    },
    [open],
  );

  const rowAction = useCallback(
    (row: TransactionRow, action: RowAction) => {
      if (action === "transfer" && row.transferPair) {
        open({ kind: "transfer", pair: row.transferPair });
        return;
      }
      const transaction = asTransaction(row);
      if (!transaction) return;
      if (action === "edit") open({ kind: "edit", transaction });
      if (action === "convert") open({ kind: "convert", transaction });
      if (action === "assignSeries") open({ kind: "assignSeries", transaction });
      if (action === "assignTrip") open({ kind: "bulk", action: "assignTrip", rows: [row] });
      if (action === "changeType") void changeType(transaction);
      if (action === "delete") void deleteOne(transaction);
    },
    [changeType, deleteOne, open],
  );

  const bulkDelete = useCallback(
    async (rows: TransactionRow[]) => {
      const isConfirmed = await confirm({
        title: `Delete ${countLabel(rows.length)}?`,
        description:
          "They are removed for everyone in this tracker. Bookings of a series are removed as single exceptions; the series keeps running.",
        confirmLabel: "Delete",
        destructive: true,
      });
      if (isConfirmed)
        await runBulk(
          "delete",
          rows.map((r) => r.id),
        );
    },
    [confirm, runBulk],
  );

  return {
    dialog,
    open,
    close,
    openRow,
    rowAction,
    runBulk,
    bulkDelete,
    deleteOne,
    deleteSeriesBooking,
    confirmDialogProps: dialogProps,
  };
}

export type TransactionActions = ReturnType<typeof useTransactionActions>;
