import { useState } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/react/shared/ErrorState";
import { LoadingSkeleton } from "@/components/react/shared/LoadingSkeleton";
import { StatCard } from "@/components/react/shared/StatCard";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useConfirm } from "@/hooks/useConfirm";
import { useTrip } from "@/hooks/useTrips";
import { api, errorMessage } from "@/lib/api-client";
import { emit } from "@/lib/events";
import { formatCurrency } from "@/lib/format";
import { t, tn } from "@/lib/i18n";
import { tripLength } from "@/lib/trips";
import type { Transaction } from "@/shared/types";

import { LinkBookingsDialog } from "./LinkBookingsDialog";
import { LinkedBookings } from "./LinkedBookings";
import { SpendingByDay } from "./SpendingByDay";
import { TripFormDialog } from "./TripFormDialog";
import { TripHero } from "./TripHero";

interface TripDetailProps {
  tripId: string;
}

const sum = (rows: Transaction[]) => rows.reduce((total, tx) => total + tx.amount, 0);

/** One trip: cover, what it cost, spending per day and its bookings. */
export function TripDetail({ tripId }: TripDetailProps) {
  const { trip, transactions, isLoading, error, refetch } = useTrip(tripId);
  const [isEditing, setIsEditing] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const { confirm, dialogProps } = useConfirm();

  if (isLoading) return <LoadingSkeleton variant="cards" count={3} label={t("Loading trip")} />;
  if (error || !trip) {
    return (
      <div className="flex flex-col gap-4">
        <a href="/dashboard/trips" className="text-sm font-medium underline underline-offset-4">
          {t("All trips")}
        </a>
        <ErrorState message={error ?? t("Trip not found")} onRetry={() => void refetch()} />
      </div>
    );
  }

  const expenses = transactions.filter((tx) => tx.type === "expense");
  const incomes = transactions.filter((tx) => tx.type === "income");
  const spent = sum(expenses);
  const income = sum(incomes);
  const net = spent - income;
  const days = tripLength(trip);

  const remove = async (tx: Transaction) => {
    const ok = await confirm({
      title: t("Remove {description} from the trip?", { description: tx.description }),
      description: t("The booking itself is kept, only its link to this trip goes."),
      confirmLabel: t("Remove"),
    });
    if (!ok) return;
    try {
      await api.delete(`/api/trips/${trip.id}/transactions`, { transactionIds: [tx.id] });
      emit("transactions-changed");
      toast.success(t("Removed from the trip"));
    } catch (err) {
      toast.error(errorMessage(err, t("Could not remove that from the trip")));
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <TripHero trip={trip} onEdit={() => setIsEditing(true)} />
      <section aria-label={t("Totals")} className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          className="col-span-2 sm:col-span-1"
          label={t("Spent on this trip")}
          value={spent}
          kind="expense"
          caption={[
            tn("{count} booking", "{count} bookings", expenses.length),
            days && spent ? t("{amount} per day", { amount: formatCurrency(spent / days) }) : "",
          ]
            .filter(Boolean)
            .join(", ")}
        />
        <StatCard
          label={t("Income")}
          value={income}
          kind="income"
          caption={
            incomes.length ? incomes.map((tx) => tx.description).join(", ") : t("None linked")
          }
        />
        <StatCard
          label={t("Net cost")}
          value={Math.abs(net)}
          kind={net > 0 ? "expense" : "income"}
          caption={t("Spent minus income")}
        />
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_1.3fr]">
        <SpendingByDay trip={trip} expenses={expenses} />
        <LinkedBookings
          transactions={transactions}
          onAdd={() => setIsLinking(true)}
          onRemove={remove}
        />
      </div>
      <TripFormDialog
        open={isEditing}
        onOpenChange={setIsEditing}
        trip={trip}
        onSaved={() => void refetch()}
        onDeleted={() => {
          window.location.href = "/dashboard/trips";
        }}
      />
      <LinkBookingsDialog open={isLinking} onOpenChange={setIsLinking} trip={trip} />
      <ConfirmDialog {...dialogProps} />
    </div>
  );
}
